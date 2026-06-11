import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

def run_query(q):
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    cur.execute(q)
    res = cur.fetchall()
    cur.close()
    conn.close()
    return res

# 1. Get total raw amounts
print("Fetching raw source sums...")

# Expenses
raw_expenses_sum = run_query("SELECT SUM(amount)::numeric FROM akfa_medline.expenses_goods WHERE exec_protocol_id IS NOT NULL")[0][0]
raw_expenses_count = run_query("SELECT COUNT(DISTINCT exec_protocol_id) FROM akfa_medline.expenses_goods WHERE exec_protocol_id IS NOT NULL")[0][0]

# Services with exec_protocol_id
raw_services_exec_sum = run_query("SELECT SUM(amount)::numeric FROM akfa_medline.mart_services WHERE exec_protocol_id IS NOT NULL")[0][0]
raw_services_exec_count = run_query("SELECT COUNT(DISTINCT exec_protocol_id) FROM akfa_medline.mart_services WHERE exec_protocol_id IS NOT NULL")[0][0]

# Services with visit_id but no exec_protocol_id
raw_services_visit_sum = run_query("SELECT SUM(amount)::numeric FROM akfa_medline.mart_services WHERE exec_protocol_id IS NULL AND visit_id IS NOT NULL")[0][0]
raw_services_visit_count = run_query("SELECT COUNT(DISTINCT visit_id) FROM akfa_medline.mart_services WHERE exec_protocol_id IS NULL AND visit_id IS NOT NULL")[0][0]

# Payments (invoices)
raw_invoices_sum = run_query("SELECT SUM(invoice_sum) FROM (SELECT DISTINCT patient_id, invoice_numb, invoice_sum::numeric as invoice_sum FROM akfa_medline.payments WHERE invoice_numb IS NOT NULL AND patient_id IS NOT NULL) t")[0][0]
raw_invoices_count = run_query("SELECT COUNT(DISTINCT invoice_numb) FROM akfa_medline.payments WHERE invoice_numb IS NOT NULL AND patient_id IS NOT NULL")[0][0]

print(f"Raw Expenses Sum: {raw_expenses_sum} (Unique Protocols: {raw_expenses_count})")
print(f"Raw Services (Protocol) Sum: {raw_services_exec_sum} (Unique Protocols: {raw_services_exec_count})")
print(f"Raw Services (Visit) Sum: {raw_services_visit_sum} (Unique Visits: {raw_services_visit_count})")
print(f"Raw Invoices Sum: {raw_invoices_sum} (Unique Invoices: {raw_invoices_count})")

# 2. Reconcile with the final query
print("\nReconciling with the final query...")

query_body = """
WITH invoices AS (
    SELECT DISTINCT ON (patient_id, invoice_numb)
        patient_id, visit_id, exec_protocol_id, invoice_numb, invoice_date, invoice_sum::numeric as invoice_sum,
        NULLIF(regexp_replace(invoice_numb, '\\D', '', 'g'), '')::bigint AS invoice_id_numeric
    FROM akfa_medline.payments
    WHERE invoice_numb IS NOT NULL AND patient_id IS NOT NULL
),
payments AS (
    SELECT DISTINCT ON (patient_id, payment_numb)
        patient_id, payment_numb, payment_date, payment_sum::numeric as payment_sum
    FROM akfa_medline.payments
    WHERE payment_numb LIKE 'pay%' AND patient_id IS NOT NULL
),
unlinked_payments_info AS (
    SELECT 
        p.patient_id,
        string_agg(DISTINCT p.payment_numb || ': ' || p.payment_sum::text, ', ') as unlinked_payments
    FROM payments p
    LEFT JOIN akfa_medline.payments pl ON p.patient_id = pl.patient_id AND p.payment_numb = pl.payment_numb AND pl.invoice_numb IS NOT NULL
    WHERE pl.payment_numb IS NULL
    GROUP BY p.patient_id
),
payment_links AS (
    SELECT DISTINCT patient_id, payment_numb, invoice_numb
    FROM akfa_medline.payments
    WHERE payment_numb LIKE 'pay%' AND invoice_numb IS NOT NULL AND patient_id IS NOT NULL
),
primary_payment_to_invoice AS (
    SELECT 
        l.patient_id,
        l.payment_numb,
        p.payment_date,
        l.invoice_numb,
        i.invoice_date,
        i.invoice_id_numeric,
        p.payment_sum,
        i.invoice_sum,
        GREATEST(0, LEAST(i.invoice_sum, p.payment_sum - (COALESCE(SUM(i.invoice_sum) OVER (PARTITION BY l.patient_id, l.payment_numb ORDER BY i.invoice_date NULLS LAST, i.invoice_id_numeric NULLS LAST, i.invoice_numb), 0) - i.invoice_sum))) as independent_allocated
    FROM payment_links l
    JOIN payments p ON l.patient_id = p.patient_id AND l.payment_numb = p.payment_numb
    JOIN invoices i ON l.patient_id = i.patient_id AND l.invoice_numb = i.invoice_numb
),
invoice_caps AS (
    SELECT 
        patient_id,
        invoice_numb, 
        MAX(invoice_sum) as invoice_sum,
        SUM(independent_allocated) as total_independent_allocated,
        LEAST(MAX(invoice_sum), SUM(independent_allocated)) as capped_allocated
    FROM primary_payment_to_invoice
    GROUP BY patient_id, invoice_numb
),
actual_primary_allocation AS (
    SELECT 
        pa.patient_id,
        pa.payment_numb,
        pa.invoice_numb,
        pa.independent_allocated,
        ic.capped_allocated,
        GREATEST(0, LEAST(pa.independent_allocated, ic.capped_allocated - (COALESCE(SUM(pa.independent_allocated) OVER (PARTITION BY pa.patient_id, pa.invoice_numb ORDER BY pa.payment_date NULLS LAST, pa.payment_numb), 0) - pa.independent_allocated))) as actual_allocated
    FROM primary_payment_to_invoice pa
    JOIN invoice_caps ic ON pa.patient_id = ic.patient_id AND pa.invoice_numb = ic.invoice_numb
),
payment_true_leftovers AS (
    SELECT 
        p.patient_id,
        p.payment_numb,
        p.payment_date,
        p.payment_sum,
        COALESCE(SUM(apa.actual_allocated), 0) as total_used_in_primary,
        GREATEST(0, p.payment_sum - COALESCE(SUM(apa.actual_allocated), 0)) as payment_leftover
    FROM payments p
    LEFT JOIN actual_primary_allocation apa ON p.patient_id = apa.patient_id AND p.payment_numb = apa.payment_numb
    WHERE EXISTS (SELECT 1 FROM payment_links pl WHERE pl.patient_id = p.patient_id AND pl.payment_numb = p.payment_numb)
    GROUP BY p.patient_id, p.payment_numb, p.payment_date, p.payment_sum
),
unpaid_balances AS (
    SELECT 
        i.patient_id,
        i.invoice_numb,
        i.invoice_date,
        i.invoice_id_numeric,
        i.invoice_sum,
        COALESCE(ic.capped_allocated, 0) as primary_allocated,
        GREATEST(0, i.invoice_sum - COALESCE(ic.capped_allocated, 0)) as remaining_balance
    FROM invoices i
    LEFT JOIN invoice_caps ic ON i.patient_id = ic.patient_id AND i.invoice_numb = ic.invoice_numb
),
secondary_payment_to_invoice AS (
    SELECT 
        l.patient_id,
        l.payment_numb,
        l.invoice_numb,
        pl.payment_leftover,
        ub.remaining_balance,
        GREATEST(0, LEAST(ub.remaining_balance, pl.payment_leftover - (COALESCE(SUM(ub.remaining_balance) OVER (PARTITION BY l.patient_id, l.payment_numb ORDER BY ub.invoice_date NULLS LAST, ub.invoice_id_numeric NULLS LAST, l.invoice_numb), 0) - ub.remaining_balance))) as secondary_independent_allocated
    FROM payment_links l
    JOIN payment_true_leftovers pl ON l.patient_id = pl.patient_id AND l.payment_numb = pl.payment_numb
    JOIN unpaid_balances ub ON l.patient_id = ub.patient_id AND l.invoice_numb = ub.invoice_numb
),
secondary_invoice_caps AS (
    SELECT 
        patient_id,
        invoice_numb,
        MAX(remaining_balance) as remaining_balance,
        SUM(secondary_independent_allocated) as total_secondary_independent_allocated,
        LEAST(MAX(remaining_balance), SUM(secondary_independent_allocated)) as secondary_capped_allocated
    FROM secondary_payment_to_invoice
    GROUP BY patient_id, invoice_numb
),
secondary_actual_allocation AS (
    SELECT 
        sa.patient_id,
        sa.payment_numb,
        sa.invoice_numb,
        sa.secondary_independent_allocated,
        sc.secondary_capped_allocated,
        GREATEST(0, LEAST(sa.secondary_independent_allocated, sc.secondary_capped_allocated - (COALESCE(SUM(sa.secondary_independent_allocated) OVER (PARTITION BY sa.patient_id, sa.invoice_numb ORDER BY sa.payment_numb), 0) - sa.secondary_independent_allocated))) as secondary_actual_allocated
    FROM secondary_payment_to_invoice sa
    JOIN secondary_invoice_caps sc ON sa.patient_id = sc.patient_id AND sa.invoice_numb = sc.invoice_numb
),
final_allocations_combined AS (
    SELECT 
        l.patient_id,
        l.payment_numb,
        l.invoice_numb,
        COALESCE(apa.actual_allocated, 0) + COALESCE(saa.secondary_actual_allocated, 0) as final_allocated
    FROM payment_links l
    LEFT JOIN actual_primary_allocation apa ON l.patient_id = apa.patient_id AND l.payment_numb = apa.payment_numb AND l.invoice_numb = apa.invoice_numb
    LEFT JOIN secondary_actual_allocation saa ON l.patient_id = saa.patient_id AND l.payment_numb = saa.payment_numb AND l.invoice_numb = saa.invoice_numb
),
payment_final_leftovers AS (
    SELECT 
        ptl.patient_id,
        ptl.payment_numb,
        ptl.payment_sum,
        GREATEST(0, ptl.payment_leftover - COALESCE(SUM(saa.secondary_actual_allocated), 0)) as payment_leftover
    FROM payment_true_leftovers ptl
    LEFT JOIN secondary_actual_allocation saa ON ptl.patient_id = saa.patient_id AND ptl.payment_numb = saa.payment_numb
    GROUP BY ptl.patient_id, ptl.payment_numb, ptl.payment_sum, ptl.payment_leftover
),
invoice_shared_payments_info AS (
    SELECT 
        pl.patient_id,
        pl.invoice_numb, 
        string_agg(DISTINCT pl.payment_numb || ': ' || pfl.payment_sum::text, ', ') as shared_payments,
        string_agg(DISTINCT pl.payment_numb || ': ' || pfl.payment_leftover, ', ') as shared_payments_leftovers
    FROM payment_links pl
    JOIN payment_final_leftovers pfl ON pl.patient_id = pfl.patient_id AND pl.payment_numb = pfl.payment_numb
    GROUP BY pl.patient_id, pl.invoice_numb
),
invoice_shared_invoices AS (
    SELECT 
        l1.patient_id,
        l1.invoice_numb AS target_invoice, 
        l2.invoice_numb AS shared_invoice
    FROM payment_links l1
    JOIN payment_links l2 ON l1.patient_id = l2.patient_id AND l1.payment_numb = l2.payment_numb
    WHERE l1.invoice_numb != l2.invoice_numb
),
invoice_shared_list AS (
    SELECT patient_id, target_invoice as invoice_numb, string_agg(DISTINCT shared_invoice, ', ') as shared_invoices
    FROM invoice_shared_invoices
    GROUP BY patient_id, target_invoice
),
invoice_balances AS (
    SELECT 
        i.patient_id,
        i.visit_id,
        i.exec_protocol_id,
        i.invoice_numb,
        i.invoice_date,
        i.invoice_sum,
        i.invoice_id_numeric,
        COALESCE(SUM(fac.final_allocated), 0) as allocated_payment,
        GREATEST(0, i.invoice_sum - COALESCE(SUM(fac.final_allocated), 0)) as payment_left
    FROM invoices i
    LEFT JOIN final_allocations_combined fac ON i.patient_id = fac.patient_id AND i.invoice_numb = fac.invoice_numb
    GROUP BY i.patient_id, i.visit_id, i.exec_protocol_id, i.invoice_numb, i.invoice_date, i.invoice_sum, i.invoice_id_numeric
),
mart_services_by_exec AS (
    SELECT DISTINCT ON (exec_protocol_id) 
        exec_protocol_id, 
        clinic_card_id
    FROM akfa_medline.mart_services
    WHERE exec_protocol_id IS NOT NULL AND clinic_card_id IS NOT NULL
    ORDER BY exec_protocol_id, date_start_origin ASC
),
mart_services_by_visit AS (
    SELECT DISTINCT ON (visit_id) 
        visit_id, 
        clinic_card_id
    FROM akfa_medline.mart_services
    WHERE visit_id IS NOT NULL AND clinic_card_id IS NOT NULL
    ORDER BY visit_id, date_start_origin ASC
),
mart_clinic_card_payments as (
SELECT 
    ib.patient_id, 
    ib.visit_id, 
    ib.exec_protocol_id,
    COALESCE(cc_exec.clinic_card_id, cc_visit.clinic_card_id) as clinic_card_id,
    ib.invoice_numb, 
    ib.invoice_date,
    ib.invoice_sum,
    sl.shared_invoices,
    spi.shared_payments,
    spi.shared_payments_leftovers,
    up.unlinked_payments,
    ib.allocated_payment,
    ib.payment_left,
    CASE 
        WHEN ib.allocated_payment >= ib.invoice_sum THEN 'Paid'
        WHEN ib.allocated_payment > 0 THEN 'Partially Paid'
        ELSE 'Unpaid'
    END as payment_status 
FROM invoice_balances ib
LEFT JOIN invoice_shared_list sl ON ib.patient_id = sl.patient_id AND ib.invoice_numb = sl.invoice_numb
LEFT JOIN invoice_shared_payments_info spi ON ib.patient_id = spi.patient_id AND ib.invoice_numb = spi.invoice_numb
LEFT JOIN unlinked_payments_info up ON ib.patient_id = up.patient_id
LEFT JOIN mart_services_by_exec cc_exec ON ib.exec_protocol_id = cc_exec.exec_protocol_id
LEFT JOIN mart_services_by_visit cc_visit ON ib.visit_id = cc_visit.visit_id
ORDER BY ib.patient_id, ib.invoice_date NULLS LAST, ib.invoice_id_numeric NULLS LAST, ib.invoice_numb
),
expenses as (
    select exec_protocol_id, sum(amount) as expenses_amount 
    from akfa_medline.expenses_goods
    where exec_protocol_id is not NULL
    group by 1
),
services_by_exec as (
    select exec_protocol_id, min(visit_id) as visit_id, min(clinic_card_id) as clinic_card_id, sum(amount) as services_amount
    from akfa_medline.mart_services
    where exec_protocol_id is not null
    group by 1
),
services_by_visit as (
    select visit_id, min(clinic_card_id) as clinic_card_id, sum(amount) as services_amount
    from akfa_medline.mart_services
    where exec_protocol_id is null and visit_id is not null
    group by 1
),
part_exec as (
    select 
        coalesce(p.patient_id, s.clinic_card_id) as patient_id, 
        coalesce(p.visit_id, s.visit_id) as visit_id, 
        coalesce(p.exec_protocol_id, e.exec_protocol_id, s.exec_protocol_id) as exec_protocol_id, 
        coalesce(p.clinic_card_id, s.clinic_card_id) as clinic_card_id,
        p.invoice_numb, 
        p.invoice_date, 
        p.invoice_sum, 
        p.shared_invoices, 
        p.shared_payments, 
        p.shared_payments_leftovers,
        p.unlinked_payments, 
        p.allocated_payment, 
        p.payment_left, 
        p.payment_status,
        e.expenses_amount, 
        s.services_amount
    from (select * from mart_clinic_card_payments where exec_protocol_id is not null) p
    full join expenses e on p.exec_protocol_id = e.exec_protocol_id
    full join services_by_exec s on coalesce(p.exec_protocol_id, e.exec_protocol_id) = s.exec_protocol_id
),
part_visit as (
    select 
        coalesce(p.patient_id, s.clinic_card_id) as patient_id, 
        coalesce(p.visit_id, s.visit_id) as visit_id, 
        p.exec_protocol_id, 
        coalesce(p.clinic_card_id, s.clinic_card_id) as clinic_card_id,
        p.invoice_numb, 
        p.invoice_date, 
        p.invoice_sum, 
        p.shared_invoices, 
        p.shared_payments, 
        p.shared_payments_leftovers,
        p.unlinked_payments, 
        p.allocated_payment, 
        p.payment_left, 
        p.payment_status,
        null::numeric as expenses_amount,
        s.services_amount
    from (select * from mart_clinic_card_payments where exec_protocol_id is null) p
    full join services_by_visit s on p.visit_id = s.visit_id
),
final_result as (
    select 
        patient_id, visit_id, exec_protocol_id, clinic_card_id,
        invoice_numb, invoice_date, invoice_sum, shared_invoices, shared_payments, shared_payments_leftovers,
        unlinked_payments, allocated_payment, payment_left, payment_status,
        expenses_amount,
        services_amount
    from part_exec
    union all
    select 
        patient_id, visit_id, exec_protocol_id, clinic_card_id,
        invoice_numb, invoice_date, invoice_sum, shared_invoices, shared_payments, shared_payments_leftovers,
        unlinked_payments, allocated_payment, payment_left, payment_status,
        expenses_amount,
        services_amount
    from part_visit
)
"""

# Reconcile expenses
rec_expenses = run_query(query_body + "SELECT SUM(expenses_amount)::numeric, COUNT(DISTINCT exec_protocol_id) FROM (SELECT DISTINCT exec_protocol_id, expenses_amount FROM final_result WHERE exec_protocol_id IS NOT NULL) t")[0]
print(f"Reconciled Expenses Sum: {rec_expenses[0]} (Unique Protocols: {rec_expenses[1]})")

# Reconcile services (protocol)
rec_services_exec = run_query(query_body + "SELECT SUM(services_amount)::numeric, COUNT(DISTINCT exec_protocol_id) FROM (SELECT DISTINCT exec_protocol_id, services_amount FROM final_result WHERE exec_protocol_id IS NOT NULL) t")[0]
print(f"Reconciled Services (Protocol) Sum: {rec_services_exec[0]} (Unique Protocols: {rec_services_exec[1]})")

# Reconcile services (visit)
rec_services_visit = run_query(query_body + "SELECT SUM(services_amount)::numeric, COUNT(DISTINCT visit_id) FROM (SELECT DISTINCT visit_id, services_amount FROM final_result WHERE exec_protocol_id IS NULL AND visit_id IS NOT NULL) t")[0]
print(f"Reconciled Services (Visit) Sum: {rec_services_visit[0]} (Unique Visits: {rec_services_visit[1]})")

# Reconcile invoices
rec_invoices = run_query(query_body + "SELECT SUM(invoice_sum), COUNT(DISTINCT patient_id || '-' || invoice_numb) FROM (SELECT DISTINCT patient_id, invoice_numb, invoice_sum FROM final_result WHERE invoice_numb IS NOT NULL) t")[0]
print(f"Reconciled Invoices Sum: {rec_invoices[0]} (Unique Invoices: {rec_invoices[1]})")

# Check if there are any missing keys
missing_expenses = run_query(query_body + "SELECT COUNT(*) FROM akfa_medline.expenses_goods e WHERE e.exec_protocol_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM final_result r WHERE r.exec_protocol_id = e.exec_protocol_id)")[0][0]
print(f"Missing Expenses Protocols: {missing_expenses}")

missing_services_exec = run_query(query_body + "SELECT COUNT(*) FROM akfa_medline.mart_services s WHERE s.exec_protocol_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM final_result r WHERE r.exec_protocol_id = s.exec_protocol_id)")[0][0]
print(f"Missing Services Protocols: {missing_services_exec}")

missing_services_visit = run_query(query_body + "SELECT COUNT(*) FROM akfa_medline.mart_services s WHERE s.exec_protocol_id IS NULL AND s.visit_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM final_result r WHERE r.visit_id = s.visit_id)")[0][0]
print(f"Missing Services Visits: {missing_services_visit}")

missing_invoices = run_query(query_body + "SELECT COUNT(*) FROM (SELECT DISTINCT patient_id, invoice_numb FROM invoices) i WHERE NOT EXISTS (SELECT 1 FROM final_result r WHERE r.patient_id = i.patient_id AND r.invoice_numb = i.invoice_numb)")[0][0]
print(f"Missing Invoices (by patient and numb): {missing_invoices}")

discrepant_invoices = run_query(query_body + """,
    raw_inv AS (
        SELECT patient_id, invoice_numb, invoice_sum FROM invoices
    ),
    rec_inv AS (
        SELECT DISTINCT patient_id, invoice_numb, invoice_sum FROM final_result WHERE invoice_numb IS NOT NULL
    )
    SELECT r.patient_id, r.invoice_numb, r.invoice_sum, c.invoice_sum
    FROM raw_inv r
    LEFT JOIN rec_inv c ON r.patient_id = c.patient_id AND r.invoice_numb = c.invoice_numb
    WHERE c.invoice_numb IS NULL OR r.invoice_sum != c.invoice_sum
    LIMIT 10
""")
print("Discrepant invoices (first 10):", discrepant_invoices)
print("Count of discrepant invoices:", run_query(query_body + """,
    raw_inv AS (
        SELECT patient_id, invoice_numb, invoice_sum FROM invoices
    ),
    rec_inv AS (
        SELECT DISTINCT patient_id, invoice_numb, invoice_sum FROM final_result WHERE invoice_numb IS NOT NULL
    )
    SELECT COUNT(*)
    FROM raw_inv r
    LEFT JOIN rec_inv c ON r.patient_id = c.patient_id AND r.invoice_numb = c.invoice_numb
    WHERE c.invoice_numb IS NULL OR r.invoice_sum != c.invoice_sum
""")[0][0])

