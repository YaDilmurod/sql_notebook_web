import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Min and Max docum_date for 2026 in expenses_goods ---")
    cur.execute("""
        SELECT MIN(docum_date), MAX(docum_date), COUNT(*) 
        FROM akfa_medline.expenses_goods 
        WHERE EXTRACT(YEAR FROM docum_date) = 2026
    """)
    print(cur.fetchone())
    
    print("\n--- Listing counts by month in 2026 ---")
    cur.execute("""
        SELECT EXTRACT(MONTH FROM docum_date) as mon, COUNT(*) 
        FROM akfa_medline.expenses_goods 
        WHERE EXTRACT(YEAR FROM docum_date) = 2026
        GROUP BY mon 
        ORDER BY mon
    """)
    print(cur.fetchall())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
