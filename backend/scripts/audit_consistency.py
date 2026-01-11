import ast
import os
import sys
from pathlib import Path


def check_docstrings(directory: str) -> dict:
    """
    Walk through python files and check for docstrings in:
    - Modules
    - Classes
    - Functions/Methods
    """
    report = {
        "files_checked": 0,
        "missing_module_doc": [],
        "missing_class_doc": [],
        "missing_func_doc": [],
    }

    base_path = Path(directory)

    for py_file in base_path.rglob("*.py"):
        # Skip tests, venv, migrations, scripts
        if any(
            x in str(py_file)
            for x in ["tests", "migrations", ".venv", "scripts", "__pycache__"]
        ):
            continue

        report["files_checked"] += 1

        try:
            with open(py_file, "r", encoding="utf-8") as f:
                content = f.read()

            tree = ast.parse(content)

            # Check module docstring
            if not ast.get_docstring(tree):
                report["missing_module_doc"].append(str(py_file.relative_to(base_path)))

            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef):
                    if not ast.get_docstring(node):
                        report["missing_class_doc"].append(
                            f"{py_file.relative_to(base_path)}::{node.name}"
                        )
                elif isinstance(node, ast.FunctionDef) or isinstance(
                    node, ast.AsyncFunctionDef
                ):
                    # Skip __init__ if class has docstring? No, strictly check all.
                    if not ast.get_docstring(node):
                        report["missing_func_doc"].append(
                            f"{py_file.relative_to(base_path)}::{node.name}"
                        )

        except Exception as e:
            print(f"Error parsing {py_file}: {e}")

    return report


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python audit_consistency.py <directory>")
        sys.exit(1)

    target_dir = sys.argv[1]
    results = check_docstrings(target_dir)

    print(f"=== Consistency Audit: Docstrings ===")
    print(f"Directory: {target_dir}")
    print(f"Files Checked: {results['files_checked']}")
    print(f"\nMissing Module Docstrings ({len(results['missing_module_doc'])}):")
    for f in results["missing_module_doc"][:20]:  # Limit output
        print(f"  - {f}")
    if len(results["missing_module_doc"]) > 20:
        print(f"  ... and {len(results['missing_module_doc']) - 20} more")

    print(f"\nMissing Class Docstrings ({len(results['missing_class_doc'])}):")
    for f in results["missing_class_doc"][:20]:
        print(f"  - {f}")
    if len(results["missing_class_doc"]) > 20:
        print(f"  ... and {len(results['missing_class_doc']) - 20} more")

    print(f"\nMissing Function Docstrings ({len(results['missing_func_doc'])}):")
    for f in results["missing_func_doc"][:20]:
        print(f"  - {f}")
    if len(results["missing_func_doc"]) > 20:
        print(f"  ... and {len(results['missing_func_doc']) - 20} more")

    # Fail if significant issues? Or just report. User said "full check".
    # We will just report for now.
