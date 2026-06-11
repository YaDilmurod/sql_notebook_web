import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Check exec_protocols table ---")
    cur.execute("SELECT * FROM akfa_medline.exec_protocols WHERE id = 23692")
    print("exec_protocols with id = 23692:", cur.fetchall())
    
    cur.execute("SELECT * FROM akfa_medline.exec_protocols WHERE exec_protocol_id = 23692")
    print("exec_protocols with exec_protocol_id = 23692:", cur.fetchall())
except Exception as e:
    print("exec_protocols check error:", e)

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    print("\n--- Check patients table ---")
    cur.execute("SELECT * FROM akfa_medline.patients WHERE id = 23692")
    print("patients with id = 23692:", cur.fetchall())
except Exception as e:
    print("patients check error:", e)

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    print("\n--- Check clinic_cards table ---")
    cur.execute("SELECT * FROM akfa_medline.clinic_cards WHERE id = 23692")
    print("clinic_cards with id = 23692:", cur.fetchall())
except Exception as e:
    print("clinic_cards check error:", e)

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    print("\n--- Check amb_services table ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.amb_services WHERE exec_protocol_id = 23692")
    print("amb_services with exec_protocol_id = 23692 count:", cur.fetchone()[0])
except Exception as e:
    print("amb_services check error:", e)
