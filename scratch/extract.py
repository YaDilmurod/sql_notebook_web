import json
import os

transcript_path = "/Users/didi/.gemini/antigravity/brain/91d9b0c7-53d4-4e1d-a957-a56ca5411528/.system_generated/logs/transcript.jsonl"
output_path = "/Users/didi/Desktop/personal/projects/sql_notebook_web/export_table_v6.py"

with open(transcript_path, "r") as f:
    for line in f:
        obj = json.loads(line)
        step = obj.get("step_index")
        
        # Step 426 was the write_to_file
        if step == 426:
            tc = obj["tool_calls"][0]
            cc = tc["args"]["CodeContent"]
            # Let's decode if it's a JSON string
            if cc.startswith('"') and cc.endswith('"'):
                # We can use eval or json.loads
                try:
                    # Let us try json.loads
                    code = json.loads(cc)
                except Exception as e:
                    print(f"json.loads failed for step 426: {e}")
                    # Let us try decoding via eval
                    try:
                        code = eval(cc)
                    except Exception as e2:
                        print(f"eval failed for step 426: {e2}")
                        # Fallback: just strip leading/trailing quotes and replace escaped chars
                        code = cc[1:-1].replace('\\n', '\n').replace('\\t', '\t').replace('\\"', '"').replace('\\\\', '\\')
            else:
                code = cc
            
            with open(output_path, "w") as out:
                out.write(code)
            print("Successfully extracted step 426 to export_table_v6.py")
            
        # Step 436 was the replace_file_content
        if step == 436:
            tc = obj["tool_calls"][0]
            args = tc["args"]
            
            def parse_arg(val):
                if isinstance(val, str) and val.startswith('"') and val.endswith('"'):
                    try:
                        return json.loads(val)
                    except Exception:
                        try:
                            return eval(val)
                        except Exception:
                            return val[1:-1].replace('\\n', '\n').replace('\\t', '\t').replace('\\"', '"').replace('\\\\', '\\')
                return val
            
            target = parse_arg(args.get("TargetContent", ""))
            replacement = parse_arg(args.get("ReplacementContent", ""))
            
            with open(output_path, "r") as out:
                content = out.read()
            
            if target in content:
                content = content.replace(target, replacement, 1)
                with open(output_path, "w") as out:
                    out.write(content)
                print("Successfully applied step 436 replacements to export_table_v6.py")
            else:
                print("Target content not found in export_table_v6.py for step 436 replacement!")
