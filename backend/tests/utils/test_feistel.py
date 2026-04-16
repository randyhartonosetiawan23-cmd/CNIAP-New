import pytest
from app.utils.feistel import FeistelCipher


class TestFeistelCipher:
    @pytest.fixture
    def cipher(self):
        return FeistelCipher(key="my-secret-key", rounds=4)

    def test_encrypt_decrypt_cycle(self, cipher):
        """Test that decrypt(encrypt(x)) == x"""
        for i in [1, 100, 9999, 123456]:
            encrypted = cipher.encrypt(i)
            decrypted = cipher.decrypt(encrypted)
            assert decrypted == i

    def test_bijective_property(self, cipher):
        """Test uniqueness of collisions for small range"""
        # Encrypt range 0-1000, all outputs must be unique
        inputs = range(1000)
        outputs = {cipher.encrypt(x) for x in inputs}
        assert len(outputs) == 1000

    def test_generate_code_format(self, cipher):
        code = cipher.generate_code(1)
        # Should be 8 hex chars
        assert len(code) == 8
        # Should be hex
        int(code, 16)  # Should not raise

    def test_generate_code_with_prefix(self, cipher):
        code = cipher.generate_code(123, prefix="VOUCHER")
        assert code.startswith("VOUCHER-")
        assert len(code) == 8 + 8  # prefix + hyphen + 8 hex

    def test_different_keys_produce_different_outputs(self):
        c1 = FeistelCipher("key1")
        c2 = FeistelCipher("key2")
        val = 12345
        assert c1.encrypt(val) != c2.encrypt(val)

    def test_bit_width_changes_output_range(self):
        c = FeistelCipher("key")
        # 16 bits -> max value 65535
        val = 10
        enc = c.encrypt(val, bits=16)
        assert enc < 65536
