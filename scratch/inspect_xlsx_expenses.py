import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Columns of xlsx_expenses ---")
    cur.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'akfa_medline' AND table_name = 'xlsx_expenses'")
    print(cur.fetchall())
    
    print("\n--- Check distinct patient names or IDs in xlsx_expenses ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.xlsx_expenses")
    print("Total rows in xlsx_expenses:", cur.fetchone()[0])
    
    # Let's search if any column contains 'Садиков'
    # We don't know the column names yet, but usually there is 'фио' or similar.
    # Let's inspect first row of xlsx_expenses
    cur.execute("SELECT * FROM akfa_medline.xlsx_expenses LIMIT 1")
    print("Sample row:", cur.fetchone())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
