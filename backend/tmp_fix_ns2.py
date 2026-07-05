"""Fix NATS ensure_stream to merge subjects instead of replacing."""

from pathlib import Path

nats_path = Path("/home/ict-sysadmin/cniap-project/backend/app/core/nats.py")
content = nats_path.read_text()

old_ensure = '''    async def ensure_stream(
        self,
        name: str,
        subjects: list[str],
        *,
        max_age: float | None = None,
        max_bytes: int | None = None,
    ) -> None:
        """Create a JetStream stream if it does not exist."""
        if not self.js:
            return
        config = StreamConfig(
            name=name,
            subjects=subjects,
            retention=RetentionPolicy.LIMITS,
            storage=StorageType.FILE,
            max_age=max_age,
            max_bytes=max_bytes,
        )
        try:
            await self.js.stream_info(name)
        except Exception:
            await self.js.add_stream(config)
            logger.info("nats.stream.created", stream=name, subjects=subjects)
            return

        try:
            await self.js.update_stream(config)
        except Exception as exc:
            logger.warning("nats.stream.update_failed", stream=name, error=str(exc))'''

new_ensure = '''    async def ensure_stream(
        self,
        name: str,
        subjects: list[str],
        *,
        max_age: float | None = None,
        max_bytes: int | None = None,
    ) -> None:
        """Create a JetStream stream if it does not exist, or merge subjects."""
        if not self.js:
            return

        try:
            info = await self.js.stream_info(name)
            # Merge new subjects with existing ones (never lose subjects)
            existing = info.config.subjects or []
            merged = list(set(existing + subjects))
            if set(merged) != set(existing):
                config = StreamConfig(
                    name=name,
                    subjects=merged,
                    retention=info.config.retention,
                    storage=info.config.storage,
                    max_age=max_age or info.config.max_age,
                    max_bytes=max_bytes or info.config.max_bytes,
                )
                await self.js.update_stream(config)
                logger.info("nats.stream.subjects_merged", stream=name, subjects=merged)
            return
        except Exception:
            pass

        config = StreamConfig(
            name=name,
            subjects=subjects,
            retention=RetentionPolicy.LIMITS,
            storage=StorageType.FILE,
            max_age=max_age,
            max_bytes=max_bytes,
        )
        try:
            await self.js.add_stream(config)
            logger.info("nats.stream.created", stream=name, subjects=subjects)
        except Exception as exc:
            logger.warning("nats.stream.create_failed", stream=name, error=str(exc))'''

if old_ensure in content:
    content = content.replace(old_ensure, new_ensure)
    nats_path.write_text(content)
    print("FIXED: ensure_stream now merges subjects instead of replacing")
else:
    print("ERROR: Could not find ensure_stream method")
    # Debug: show first 20 chars of each line around the method
    lines = content.split("\n")
    for i, line in enumerate(lines):
        if "async def ensure_stream" in line:
            for j in range(max(0, i - 1), min(len(lines), i + 30)):
                print(f"  {j + 1}: {repr(lines[j])}")
            break
