import fs from 'fs';
import path from 'path';

const projectPath = path.resolve(process.cwd(), 'projects/63352d4f-7e53-4584-86a6-e1acd816c6b0.json');

const newSQL = `--CREATE OR REPLACE VIEW dm_unified_flow AS
WITH BaseUnifiedFlow AS (
    -- [ТВОЙ КОД ЧАСТИ 1: bookings - ОСТАВЛЯЕМ БЕЗ ИЗМЕНЕНИЙ, С БРОНЕЙ ВРЕМЕНИ]
    SELECT 
        b.id AS step_id,
        COALESCE(b.source_booking_id, b.id) AS route_id,
        b.user_id,
        u.full_name AS patient_name,
        u.telegram_id AS actor_id,
        'BOOKING' AS flow_type,
        sc.id AS service_category_id,
        CASE WHEN sc.name IS NULL AND (a.login ILIKE 'vop%' or a.login ILIKE 'gp%') THEN 'ВОП' ELSE sc.name END AS service_name,
        parent_sc.name AS parent_service_name,
        sc.doctor_type, a.id AS admin_id, a.login AS doctor_login,
        TO_TIMESTAMP(TO_CHAR(b.date, 'YYYY-MM-DD') || ' ' || b.start_at, 'YYYY-MM-DD HH24:MI')::timestamp AS planned_datetime,
        (s.started_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent' AS actual_start_time,
        (s.ended_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent' AS actual_end_time,
        NULLIF(
            CASE 
                -- ВНЕДРЕНО ИЗМЕНЕНИЕ 1: Считаем онлайн-ожидание только для сегодняшних дат
                WHEN s.started_at IS NULL AND b.status IN ('BOOKED', 'ACTIVE') 
                     AND b.date::date = (NOW() AT TIME ZONE 'Asia/Tashkent')::date 
                     AND (NOW() AT TIME ZONE 'Asia/Tashkent') > TO_TIMESTAMP(TO_CHAR(b.date, 'YYYY-MM-DD') || ' ' || b.start_at, 'YYYY-MM-DD HH24:MI')::timestamp
                     THEN GREATEST(0, EXTRACT(EPOCH FROM ((NOW() AT TIME ZONE 'Asia/Tashkent') - TO_TIMESTAMP(TO_CHAR(b.date, 'YYYY-MM-DD') || ' ' || b.start_at, 'YYYY-MM-DD HH24:MI')::timestamp))/60)
                WHEN s.started_at IS NOT NULL 
                     THEN GREATEST(0, EXTRACT(EPOCH FROM (((s.started_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent') - TO_TIMESTAMP(TO_CHAR(b.date, 'YYYY-MM-DD') || ' ' || b.start_at, 'YYYY-MM-DD HH24:MI')::timestamp))/60)
                ELSE 0 
            END, 
        0) AS wait_time_minutes,
        b.status::text AS current_status, s.action::text AS session_action,
        b.source_booking_id AS parent_booking_id, NULL AS parent_session_id
    FROM bookings b
    LEFT JOIN users u ON b.user_id = u.id 
    LEFT JOIN admins a ON b.admin_id = a.id
    LEFT JOIN booking_services bs ON b.id = bs.booking_id 
    LEFT JOIN service_categories sc ON bs.service_category_id = sc.id
    LEFT JOIN service_categories parent_sc ON sc.parent_id = parent_sc.id 
    LEFT JOIN sessions s ON b.id = s.booking_id

    UNION ALL

    -- [ТВОЙ КОД ЧАСТИ 2: queues - ОСТАВЛЯЕМ БЕЗ ИЗМЕНЕНИЙ, С БРОНЕЙ ВРЕМЕНИ]
    SELECT 
        q.id AS step_id,
        COALESCE(b_parent.source_booking_id, b_parent.id) AS route_id,
        q.user_id, u.full_name AS patient_name, u.telegram_id AS actor_id,
        'LIVE_QUEUE' AS flow_type, sc.id AS service_category_id,
        sc.name AS service_name, parent_sc.name AS parent_service_name,
        sc.doctor_type, p.admin_id AS admin_id, a.login AS doctor_login,
        (q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent' AS planned_datetime,
        COALESCE(q.started_at AT TIME ZONE 'Asia/Tashkent', (q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent') AS actual_start_time,
        CASE WHEN q.status = 'FINISHED' THEN (COALESCE(p.created_at, q.updated_at) AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent' ELSE NULL END AS actual_end_time,
        NULLIF(
            CASE 
                WHEN q.started_at IS NOT NULL THEN GREATEST(0, EXTRACT(EPOCH FROM ((q.started_at AT TIME ZONE 'Asia/Tashkent') - ((q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')))/60)
                WHEN q.started_at IS NULL AND q.status = 'WAITING' THEN GREATEST(0, EXTRACT(EPOCH FROM ((NOW() AT TIME ZONE 'Asia/Tashkent') - ((q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')))/60)
                WHEN q.started_at IS NULL AND q.status IN ('ACTIVE', 'FINISHED') THEN GREATEST(0, EXTRACT(EPOCH FROM (((COALESCE(p.created_at, q.updated_at) AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent') - ((q.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')))/60)
                ELSE 0
            END, 
        0) AS wait_time_minutes,
        q.status::text AS current_status, NULL AS session_action, NULL AS parent_booking_id, q.source_session_id AS parent_session_id
    FROM queues q
    LEFT JOIN users u ON q.user_id = u.id 
    LEFT JOIN service_categories sc ON q.service_category_id = sc.id
    LEFT JOIN sessions s_parent ON q.source_session_id = s_parent.id 
    LEFT JOIN service_categories parent_sc ON sc.parent_id = parent_sc.id
    LEFT JOIN bookings b_parent ON s_parent.booking_id = b_parent.id 
    -- БРОНЯ ОТ ДУБЛИКАТОВ: Берем только самый последний результат лаборанта
    LEFT JOIN (
        SELECT 
            queue_id, 
            admin_id, 
            created_at,
            ROW_NUMBER() OVER (PARTITION BY queue_id ORDER BY created_at DESC) as rn
        FROM prescriptions 
        WHERE type = 'RESULT'
    ) p ON q.id = p.queue_id AND p.rn = 1
    LEFT JOIN admins a ON p.admin_id = a.id
),
RouteScenarios AS (
    SELECT booking_id AS route_id, MAX(scenario_number) AS scenario_number
    FROM status_logs 
    WHERE scenario_number IS NOT NULL 
    GROUP BY booking_id
),
-- НОВЫЙ БЛОК: Сбираем всё в одну кучу перед вычислением оконных функций
AssembledFlow AS (
    SELECT 
        step_id, buf.route_id, user_id, patient_name, actor_id, flow_type, service_category_id, service_name,
        COALESCE(parent_service_name, service_name) AS main_parent_service_name,
        CASE 
            WHEN doctor_type IS NULL AND (doctor_login ILIKE 'vop%' OR doctor_login ILIKE 'gp%') THEN 'ВОП' 
            WHEN doctor_type = 'DOCTOR' THEN 'Специалист' 
            WHEN doctor_type = 'LABORANT' THEN 'Лаборант' 
            ELSE doctor_type::text 
        END AS doctor_type,
        admin_id, doctor_login, planned_datetime, actual_start_time, actual_end_time, wait_time_minutes, current_status, session_action, parent_booking_id, parent_session_id,
        EXTRACT(EPOCH FROM (actual_end_time - actual_start_time)) / 60 AS service_duration_minutes,
        CASE WHEN flow_type = 'BOOKING' AND ROW_NUMBER() OVER(PARTITION BY buf.route_id, admin_id ORDER BY COALESCE(actual_start_time, planned_datetime) ASC) > 1 THEN 1 ELSE 0 END AS is_follow_up,
        TO_CHAR(DATE_TRUNC('hour', actual_start_time), 'HH24:MI') AS start_hour_text, 
        TO_CHAR(DATE_TRUNC('hour', planned_datetime), 'HH24:MI') AS planned_hour_text, 
        rs.scenario_number
    FROM BaseUnifiedFlow buf
    LEFT JOIN RouteScenarios rs ON buf.route_id = rs.route_id
),
-- ФИНАЛЬНЫЙ СЕЛЕКТ (Внедряем Радар и Дыры)
salim_table AS (
    SELECT 
        af.*,
        
        -- 1. ЗАМЕНА dm_live_radar: Флаг "Живой пациент"
        -- Visiology просто отфильтрует дашборд по is_live_now = 1
        CASE 
            WHEN current_status IN ('WAITING', 'ACTIVE') AND DATE(actual_start_time) = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tashkent')::date 
            THEN 1 ELSE 0 
        END AS is_live_now,

        -- 2. ЗАМЕНА dm_booking_gaps: Считаем провалы прямо здесь!
        LAG(service_name) OVER (PARTITION BY route_id ORDER BY actual_start_time ASC) AS prev_service_name,
        
        -- ОБНОВЛЕННАЯ ЛОГИКА GAP
        CASE 
            WHEN flow_type = 'LIVE_QUEUE' THEN wait_time_minutes
            ELSE NULLIF(
                GREATEST(0, EXTRACT(EPOCH FROM (actual_start_time - LAG(actual_end_time) OVER (PARTITION BY route_id ORDER BY actual_start_time ASC)))/60), 
            0) 
        END AS gap_to_prev_step_minutes,
        
        TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tashkent', 'HH24:MI') as upd_time,
        EXTRACT(HOUR FROM actual_start_time)::INT AS hour_id
    FROM AssembledFlow af
    ORDER BY actual_start_time
),
salim1 AS (
    SELECT 
        *,
        CASE WHEN flow_type = 'BOOKING' THEN planned_datetime::date ELSE NULL END AS booking_date,
        CASE WHEN flow_type = 'BOOKING' THEN TO_CHAR(planned_datetime, 'HH24:MI') ELSE NULL END AS booking_time,
        
        CASE 
            -- 1. Всё, что физически происходит или произошло — это ФАКТ
            WHEN current_status IN ('WAITING', 'ACTIVE', 'FINISHED') THEN 'ФАКТ'
            
            -- 2. Если это бронь на СЕГОДНЯ или БУДУЩЕЕ — это ПЛАН 
            WHEN current_status IN ('BOOKED', 'SECONDARY') 
                 AND DATE(planned_datetime) >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tashkent')::date 
                 THEN 'ПЛАН'
                 
            -- 3. Если это зависшая бронь со ВЧЕРА (или старше) — это ПОТЕРЯ (мусор)
            WHEN current_status IN ('BOOKED', 'SECONDARY') 
                 AND DATE(planned_datetime) < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tashkent')::date 
                 THEN 'ПОТЕРИ'
                 
            -- 4. Прямые отмены
            WHEN current_status IN ('ABSENT', 'CANCELLED') THEN 'ПОТЕРИ'
            
            ELSE 'ПРОЧЕЕ'
        END AS status_group
    FROM salim_table
),
salim2 AS (
    SELECT * 
    FROM salim1 as af
    WHERE 
        NOT EXISTS (
            SELECT
              1
            FROM
              salim1 af2
            WHERE
              af2.route_id = af.route_id
              AND af2.wait_time_minutes > 480
          )
          AND NOT EXISTS (
            SELECT
              1
            FROM
              salim1 af3
            WHERE
              af3.route_id = af.route_id
              AND af3.gap_to_prev_step_minutes > 1000
          )
),
map_categories AS (
    SELECT DISTINCT
        route_id,
        CASE
            WHEN main_parent_service_name = 'ВОП' OR doctor_type = 'ВОП' THEN 'ВОП'
            WHEN main_parent_service_name = 'Лаборатория' THEN 'ЛАБ'
            WHEN main_parent_service_name ILIKE '%Радиология%' OR main_parent_service_name ILIKE '%Функц%' THEN 'ДИАГ'
            WHEN doctor_type = 'Специалист' THEN 'СПЕЦАЛИСТ'
        END AS cat_name,
        CASE
            WHEN main_parent_service_name = 'ВОП' OR doctor_type = 'ВОП' THEN 1
            WHEN main_parent_service_name = 'Лаборатория' THEN 2
            WHEN main_parent_service_name ILIKE '%Радиология%' OR main_parent_service_name ILIKE '%Функц%' THEN 3
            WHEN doctor_type = 'Специалист' THEN 4
        END AS sort_order
    FROM salim2
    WHERE status_group = 'ФАКТ' 
),
flow_journeys AS (
    SELECT route_id, STRING_AGG(cat_name, ' + ' ORDER BY sort_order) AS patient_journey
    FROM map_categories WHERE cat_name IS NOT NULL GROUP BY route_id
)

SELECT 
    f.route_id,
    MAX(f.scenario_number) AS scenario_number,
    MAX(f.patient_name) AS patient_name,
    MAX(f.actor_id) AS actor_id,
    
    DATE(MIN(COALESCE(f.actual_start_time, f.planned_datetime))) AS visit_date,
    COUNT(f.step_id) AS total_steps,
    
    MIN(COALESCE(f.actual_start_time, f.planned_datetime)) AS journey_start_time,
    MAX(COALESCE(f.actual_end_time, f.actual_start_time, f.planned_datetime)) AS journey_end_time,
    
    NULLIF(SUM(f.wait_time_minutes), 0) AS total_wait_minutes,
    NULLIF(SUM(f.gap_to_prev_step_minutes), 0) AS total_gap_minutes,
    
    NULLIF(
        GREATEST(0, EXTRACT(EPOCH FROM (
            MAX(COALESCE(f.actual_end_time, f.actual_start_time, f.planned_datetime)) - 
            MIN(COALESCE(f.actual_start_time, f.planned_datetime))
        ))/60), 
    0) AS length_of_stay_minutes,
    
    CASE 
        WHEN COUNT(CASE WHEN f.current_status IN ('WAITING', 'ACTIVE') THEN 1 END) > 0 THEN 'В процессе'
        ELSE 'Завершен'
    END AS journey_status,
    
    COALESCE(MAX(j.patient_journey), 'Без категории') AS patient_journey

FROM salim2 f
LEFT JOIN flow_journeys j ON f.route_id = j.route_id
WHERE f.status_group = 'ФАКТ'
GROUP BY f.route_id;`;

try {
  const content = fs.readFileSync(projectPath, 'utf-8');
  const project = JSON.parse(content);
  
  let found = false;
  for (const cell of project.cells) {
    if (cell.name === 'patient_journey') {
      cell.content = newSQL;
      // Mark as changed so frontend re-evaluates
      if (cell._lastStatus) {
        cell._lastStatus = {
          type: 'success',
          text: 'SQL Updated'
        };
      }
      found = true;
      break;
    }
  }
  
  if (found) {
    project.updatedAt = Date.now();
    fs.writeFileSync(projectPath, JSON.stringify(project, null, 2), 'utf-8');
    console.log('Successfully updated patient_journey query in project JSON.');
  } else {
    console.error('Could not find patient_journey cell in project.');
  }
} catch (err) {
  console.error('Error updating project:', err);
}
