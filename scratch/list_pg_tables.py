import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    cur.execute("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'akfa_medline'
    """)
    print("Tables in schema akfa_medline:")
    for row in cur.fetchall():
        print(row[0])
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
