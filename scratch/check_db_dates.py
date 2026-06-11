import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    cur.execute("SELECT MIN(docum_date), MAX(docum_date) FROM akfa_medline.expenses_goods")
    print("Min and Max docum_date in expenses_goods:", cur.fetchone())
    
    cur.execute("SELECT COUNT(*), EXTRACT(YEAR FROM docum_date) as yr FROM akfa_medline.expenses_goods GROUP BY yr ORDER BY yr")
    print("Yearly counts in expenses_goods:")
    for row in cur.fetchall():
        print(f"Year {row[1]}: {row[0]} rows")
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
