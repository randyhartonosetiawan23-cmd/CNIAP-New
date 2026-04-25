import annotationlib
import contextlib


def test_hash() -> None:
    # Create a situation where a cell is involved
    def outer():
        def inner():
            # This creates a ForwardRef that captures x in a cell
            return annotationlib.ForwardRef("User")

        return inner

    f_inner = outer()
    fr = f_inner()

    if hasattr(fr, "__cell__"):
        with contextlib.suppress(TypeError):
            hash(fr.__cell__)

    with contextlib.suppress(TypeError):
        hash(fr)


if __name__ == "__main__":
    test_hash()
