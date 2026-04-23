import annotationlib


def test_hash():
    # Create a situation where a cell is involved
    def outer():
        def inner():
            # This creates a ForwardRef that captures x in a cell
            return annotationlib.ForwardRef("User")

        return inner

    f_inner = outer()
    fr = f_inner()

    if hasattr(fr, "__cell__"):
        try:
            hash(fr.__cell__)
        except TypeError:
            pass

    try:
        hash(fr)
    except TypeError:
        pass


if __name__ == "__main__":
    test_hash()
