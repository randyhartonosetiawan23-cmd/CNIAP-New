import uuid

from app.domains.academic.models.organization import Department


def test_department_hierarchy_structure():
    faculty_id = uuid.uuid4()
    parent_id = uuid.uuid4()

    # Child Department
    child = Department(
        name="Study Program A",
        code="SPA",
        faculty_id=faculty_id,
        parent_id=parent_id,
    )

    assert child.parent_id == parent_id
    assert child.faculty_id == faculty_id


def test_department_recursion_fields():
    # Verify fields exist (static check)
    assert "parent_id" in Department.model_fields

    # Pydantic validation
    dept = Department(
        name="Root Dept",
        code="ROOT",
        faculty_id=uuid.uuid4(),
        parent_id=None,
    )
    assert dept.parent_id is None
