import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz((@10.7.9.41:5432/analytic_db" # Wait, the password had @? Or ( ? Let's check from the previous connection string in project file
# The project file had: postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db
# Wait! Let's try matching the connection string exactly.
conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching for Алмагель суспензия ---")
    cur.execute("SELECT docum_date, material_name, qty_units, price, amount, exec_protocol_id FROM akfa_medline.expenses_goods WHERE material_name LIKE '%Алмагель%' LIMIT 10")
    for row in cur.fetchall():
        print(row)
        
    print("\n--- Searching for any data on 2026-04-27 11:09:07 ---")
    cur.execute("SELECT docum_date, material_name, qty_units, price, amount, exec_protocol_id FROM akfa_medline.expenses_goods WHERE docum_date BETWEEN '2026-04-27 11:08:00' AND '2026-04-27 11:10:00' LIMIT 10")
    for row in cur.fetchall():
        print(row)
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
