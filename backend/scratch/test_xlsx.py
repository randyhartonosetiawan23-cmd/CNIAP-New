import io
from openpyxl import Workbook
import zipfile

def test_xlsx_gen():
    wb = Workbook()
    ws = wb.active
    ws.append(["test"])
    output = io.BytesIO()
    wb.save(output)
    content = output.getvalue()
    
    # Check if it's a valid zip
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            print("Valid ZIP")
            print(f"Files: {z.namelist()}")
    except Exception as e:
        print(f"Invalid ZIP: {e}")

if __name__ == "__main__":
    test_xlsx_gen()
