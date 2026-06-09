import json
import os

project_path = "/Users/didi/Desktop/personal/projects/sql_notebook_web/backend/projects/project_medline_payments_0cd5373e-f984-4115-8d17-14d0a1f3bd6d.json"

with open(project_path, 'r', encoding='utf-8') as f:
    data = json.load(f)

for cell in data.get('cells', []):
    if cell.get('id') == 'b265d1e1-0ab2-478e-99a7-d0b81ad141ae':
        cell['content'] = """select distinct on(p.exec_protocol_id) 
  p.exec_protocol_id, 
  p.invoice_date, 
  p.invoice_numb, 
  p.invoice_sum, 
  p.patient_id,
  concat(pt.last_name, ' ', pt.first_name) as fullname
from akfa_medline.payments p
left join akfa_medline.patients pt on p.patient_id = pt.patient_id
where EXTRACT(year from p.invoice_date) = 2026 
  and p.exec_protocol_id is not NULL
  and (p.invoice_numb = 'MH_Inv_2049/26' or p.invoice_numb = 'MH_Inv_940/26');"""
    elif cell.get('id') == 'c2f631f7-d2ab-4147-9bdb-cb2a7deb30c8':
        cell['content'] = """WITH services AS (
    SELECT 
        "№ счета (пациент)" AS invoice_numb,
        COALESCE(TRY_CAST(REPLACE(CAST("Сумма (пациент) " AS VARCHAR), ' ', '') AS double), 0) AS services_pat_sum
    FROM st_read('/Users/didi/Desktop/personal/projects/sql_notebook_web/accuracy_data_reports.xlsx', layer='услуги')
    WHERE "№ счета (пациент)" IN ('MH_Inv_2049/26', 'MH_Inv_940/26')
),
materials AS (
    SELECT 
        CASE 
            WHEN "Счет П" LIKE 'MH_Inv%' THEN "Счет П"
            ELSE "Спонсор 1"
        END AS invoice_numb,
        CASE 
            WHEN "Счет П" LIKE 'MH_Inv%' THEN COALESCE(TRY_CAST(REPLACE(CAST("К оплате пациентом" AS VARCHAR), ' ', '') AS double), 0)
            ELSE COALESCE(TRY_CAST(REPLACE(CAST("Счет 1" AS VARCHAR), ' ', '') AS double), 0) 
        END AS materials_pat_sum
    FROM st_read('/Users/didi/Desktop/personal/projects/sql_notebook_web/accuracy_data_reports.xlsx', layer='расход материалов')
    WHERE "Счет П" IN ('MH_Inv_2049/26', 'MH_Inv_940/26') 
       OR "Спонсор 1" IN ('MH_Inv_2049/26', 'MH_Inv_940/26')
)

SELECT 
    COALESCE(s.invoice_numb, m.invoice_numb) AS invoice_numb,
    SUM(s.services_pat_sum) AS total_services_sum,
    SUM(m.materials_pat_sum) AS total_materials_sum,
    (SUM(s.services_pat_sum) + SUM(m.materials_pat_sum)) AS final_invoice_sum
FROM 
    (SELECT invoice_numb, SUM(services_pat_sum) as services_pat_sum FROM services GROUP BY invoice_numb) s
FULL OUTER JOIN 
    (SELECT invoice_numb, SUM(materials_pat_sum) as materials_pat_sum FROM materials GROUP BY invoice_numb) m
ON s.invoice_numb = m.invoice_numb
GROUP BY 1;"""

with open(project_path, 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print("Updated project JSON file.")
