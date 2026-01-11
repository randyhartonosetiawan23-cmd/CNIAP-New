from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.security.manager import get_password_hash


class UserFactory:
    @staticmethod
    def create(
        username: str = "testuser",
        password: str = "password123",
        email: str = "test@example.com",
        full_name: str = "Test User",
        role: AdminRole = AdminRole.SUPER_ADMIN,
        is_active: bool = True,
    ) -> AdminUser:
        return AdminUser(
            username=username,
            hashed_password=get_password_hash(password),
            email=email,
            full_name=full_name,
            admin_role=role,
            is_active=is_active,
        )
