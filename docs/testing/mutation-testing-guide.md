# Mutation Testing Guide

**Version:** 1.0  
**Tool:** mutmut  
**Coverage Target:** 60% mutation score

---

## What is Mutation Testing?

Mutation testing evaluates the *quality* of your tests by introducing small bugs (mutations) into your code and checking if your tests catch them.

### Example
```python
# Original code
def add(a, b):
    return a + b

# Mutated code (mutmut changes + to -)
def add(a, b):
    return a - b  # Will your tests detect this?
```

If your test fails after mutation → **Good test**  
If your test still passes → **Weak test** (needs improvement)

---

## Installation

```bash
cd backend
uv pip install --dev mutmut
```

---

## Running Mutation Tests

### Quick Start (Specific Module)
```bash
# Test a single module
cd backend
uv run mutmut run --paths-to-mutate=app/domains/identity/services/user_service.py

# View results
uv run mutmut results

# Show survivors (mutations not caught)
uv run mutmut show
```

### Full Test Suite (SLOW - 30+ minutes)
```bash
# Run on entire codebase
uv run mutmut run --paths-to-mutate=app/

# Parallel execution (faster)
uv run mutmut run --paths-to-mutate=app/ --use-coverage --no-progress
```

### Incremental Testing
```bash
# Only test changed files
git diff --name-only main | grep "\.py$" | xargs mutmut run --paths-to-mutate
```

---

## Configuration

Create `.mutmut-config.py` in backend directory:

```python
def pre_mutation(context):
    """Skip mutations in test files and migrations."""
    if "tests/" in context.filename or "alembic/" in context.filename:
        context.skip = True
```

---

## Interpreting Results

### Mutation Score
```
mutmut run
Killed: 150
Survived: 25
Timeout: 5
Total: 180

Mutation Score: 83.3%  # (Killed / Total) * 100
```

**Target:** 60%+ mutation score

| Score | Quality |
|:---:|:---|
| 90%+ | Excellent |
| 80-89% | Very Good |
| 70-79% | Good |
| 60-69% | Adequate |
| <60% | Needs Improvement |

### Mutation States

| State | Meaning | Action |
|:---|:---|:---|
| **Killed** | Test detected mutation ✅ | Good - test is effective |
| **Survived** | Mutation not detected ⚠️ | Bad - improve test |
| **Timeout** | Test took too long 🐢 | Optimize test or skip mutation |
| **Suspicious** | Unexpected behavior 🤔 | Investigate manually |

---

## Example Workflow

### 1. Run Mutation Test
```bash
uv run mutmut run --paths-to-mutate=app/domains/identity/services/user_service.py
```

### 2. View Survivors
```bash
uv run mutmut show

# Example output:
# --- app/domains/identity/services/user_service.py (line 42) ---
# - if user.is_active:
# + if not user.is_active:
```

### 3. Improve Test
```python
# Add test case to catch the mutation
def test_inactive_user_cannot_login():
    user = create_user(is_active=False)
    with pytest.raises(Unauthorized):
        login(user)
```

### 4. Re-run
```bash
uv run mutmut run --rerun
```

---

## CI/CD Integration

Add to `.github/workflows/ci-cd.yml`:

```yaml
- name: 🧬 Mutation Testing (Sample)
  working-directory: ./backend
  run: |
    # Run on critical modules only (to avoid timeout)
    uv run mutmut run \
      --paths-to-mutate=app/domains/identity/services/auth_service.py \
      --paths-to-mutate=app/domains/identity/services/password_service.py \
      --use-coverage \
      --no-progress
    
    # Check mutation score
    SCORE=$(uv run mutmut results | grep "Mutation score" | awk '{print $3}')
    if (( $(echo "$SCORE < 60" | bc -l) )); then
      echo "❌ Mutation score ($SCORE%) below target (60%)"
      exit 1
    fi
```

**Note:** Full mutation testing is too slow for CI. Run on:
- Critical modules only
- Nightly schedule
- Pre-release validation

---

## Best Practices

### 1. Focus on Critical Code
Prioritize mutation testing for:
- Authentication logic
- Authorization checks
- Payment processing
- Security-sensitive code

### 2. Use Coverage as Filter
```bash
# Only mutate covered lines (faster)
uv run mutmut run --use-coverage
```

### 3. Incremental Adoption
Start small:
1. Week 1: Test 1 critical service
2. Week 2: Add another service
3. Week 4: Cover all security-critical modules

### 4. Review Survivors
Not all survivors are bad:
- Some mutations may be semantically equivalent
- Some may be impossible to trigger
- Focus on realistic mutations

---

## Common Mutations

| Original | Mutation | Test Should Check |
|:---|:---|:---|
| `a + b` | `a - b` | Arithmetic correctness |
| `<` | `<=` | Boundary conditions |
| `and` | `or` | Boolean logic |
| `True` | `False` | Control flow |
| `return x` | `return None` | Return value validation |

---

## Troubleshooting

### "Tests Timeout"
```bash
# Increase timeout
uv run mutmut run --timeout-factor=2.0
```

### "Too Many Mutations"
```bash
# Use coverage filter
uv run mutmut run --use-coverage

# Or test specific lines
uv run mutmut run --paths-to-mutate=app/file.py:10-50
```

### "False Positives"
```python
# Skip specific mutations
def my_function():
    # pragma: no mutate
    return constant_value
```

---

## Reporting

### HTML Report
```bash
uv run mutmut html
# Open htmlcov/index.html in browser
```

### JSON Export
```bash
uv run mutmut junitxml > mutation-results.xml
```

---

## Integration with Coverage

Mutation testing complements code coverage:
- **Coverage**: Are lines executed?
- **Mutation**: Are assertions effective?

**Goal:** 80% coverage + 60% mutation score = High confidence

---

## Resources

- [mutmut Documentation](https://mutmut.readthedocs.io/)
- [Mutation Testing Best Practices](https://pitest.org/)
- [Google Testing Blog - Mutation Testing](https://testing.googleblog.com/2021/04/mutation-testing.html)
