# Healthcare Backend

PS: More documentation will be added soon...

Go backend for healthcare management platform with PostgreSQL database.

## Architecture

- **Handlers**: HTTP layer using Gin framework
- **Services**: Business logic layer with interfaces for testability
- **Models**: Data structures and database entities
- **Database**: PostgreSQL with pgxpool connection pooling

## Testing

We use a multi-layered testing approach:

### 1. Unit Tests (Fast)
- **Location**: `*_unit_test.go`
- **Dependencies**: Mock services, no database
- **Run time**: ~0.3s
- **Purpose**: Test business logic and error handling

```bash
# Run only unit tests
./test.sh unit
# or
go test -v -short -race ./pkg/handlers/... ./pkg/services/...
```

### 2. Integration Tests (Slow)
- **Location**: `*_test.go` (not `*_unit_test.go`)
- **Dependencies**: Real PostgreSQL database
- **Run time**: ~5-10s
- **Purpose**: Test end-to-end flows and database interactions

```bash
# Run only integration tests
./test.sh integration
# or
go test -v -race ./pkg/handlers/appointment/... ./pkg/handlers/auth/...
```

### 3. Service Tests
- **Location**: `*_service_test.go`
- **Dependencies**: Real database
- **Purpose**: Test service layer directly

## Running Tests

```bash
# Run all tests
./test.sh all

# Run specific package tests
go test -v ./pkg/handlers/appointment/...

# Run with coverage
go test -v -cover ./...
```

## CI/CD

GitHub Actions runs:
1. **Unit tests** on every push/PR (fast feedback)
2. **Integration tests** on every push/PR (full confidence)
3. **Linting** with golangci-lint
4. **Build verification**
