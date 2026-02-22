package medicalrecords

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSafeZipEntryName(t *testing.T) {
	t.Run("allows normalized path", func(t *testing.T) {
		name, err := safeZipEntryName(" reports/2026/result.pdf ")
		require.NoError(t, err)
		assert.Equal(t, "reports/2026/result.pdf", name)
	})

	t.Run("rejects traversal", func(t *testing.T) {
		_, err := safeZipEntryName("../../secrets.txt")
		require.Error(t, err)
	})
}

func TestZipBuildGuardLimits(t *testing.T) {
	t.Run("enforces max files", func(t *testing.T) {
		t.Setenv("ZIP_DOWNLOAD_MAX_FILES", "1")
		t.Setenv("ZIP_DOWNLOAD_MAX_BYTES", "1000")
		t.Setenv("ZIP_DOWNLOAD_MAX_DURATION_SECONDS", "30")

		guard := newZipBuildGuard()
		require.NoError(t, guard.addFile(10))
		err := guard.addFile(10)
		require.Error(t, err)
		assert.Contains(t, err.Error(), "max 1 files")
	})

	t.Run("enforces max bytes", func(t *testing.T) {
		t.Setenv("ZIP_DOWNLOAD_MAX_FILES", "10")
		t.Setenv("ZIP_DOWNLOAD_MAX_BYTES", "15")
		t.Setenv("ZIP_DOWNLOAD_MAX_DURATION_SECONDS", "30")

		guard := newZipBuildGuard()
		require.NoError(t, guard.addFile(10))
		err := guard.addFile(10)
		require.Error(t, err)
		assert.Contains(t, err.Error(), "max 15 bytes")
	})

	t.Run("enforces timeout", func(t *testing.T) {
		t.Setenv("ZIP_DOWNLOAD_MAX_FILES", "10")
		t.Setenv("ZIP_DOWNLOAD_MAX_BYTES", "1000")
		t.Setenv("ZIP_DOWNLOAD_MAX_DURATION_SECONDS", "1")

		guard := newZipBuildGuard()
		guard.startedAt = time.Now().Add(-2 * time.Second)
		err := guard.checkTimeout()
		require.Error(t, err)
		assert.Contains(t, err.Error(), "timed out")
	})
}
