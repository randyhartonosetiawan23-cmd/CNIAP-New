import sys
import annotationlib

def test_hash():
    # Create a situation where a cell is involved
    def outer():
        x = "User"
        def inner():
            # This creates a ForwardRef that captures x in a cell
            return annotationlib.ForwardRef("User")
        return inner

    f_inner = outer()
    fr = f_inner()

    print(f"FR: {fr}")
    print(f"Has __cell__: {hasattr(fr, '__cell__')}")
    if hasattr(fr, '__cell__'):
        print(f"__cell__ value: {fr.__cell__}")
        try:
            hash(fr.__cell__)
            print("__cell__ is hashable")
        except TypeError as e:
            print(f"__cell__ is NOT hashable: {e}")

    try:
        h = hash(fr)
        print(f"ForwardRef hash: {h}")
    except TypeError as e:
        print(f"ForwardRef is NOT hashable: {e}")

if __name__ == "__main__":
    test_hash()
