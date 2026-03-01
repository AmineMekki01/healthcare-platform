package vector

import (
	"context"
	"fmt"
	"log"
	"strconv"

	"github.com/qdrant/go-client/qdrant"
)

type VectorAdapter struct {
	client *qdrant.Client
}

func NewVectorAdapter(host, port string) (*VectorAdapter, error) {
	portInt, err := strconv.Atoi(port)
	if err != nil {
		return nil, fmt.Errorf("failed to convert port %q to int: %w", port, err)
	}
	client, err := qdrant.NewClient(&qdrant.Config{
		Host:   host,
		Port:   portInt,
		UseTLS: false,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create qdrant client: %w", err)
	}

	return &VectorAdapter{
		client: client,
	}, nil
}

func (a *VectorAdapter) Close() {
	if a.client != nil {
		a.client.Close()
	}
}

func (a *VectorAdapter) EnsureCollection(ctx context.Context, collectionName string, vectorSize uint64) error {
	exists, err := a.client.CollectionExists(ctx, collectionName)
	if err != nil {
		return fmt.Errorf("failed to check collection existence: %w", err)
	}

	if exists {
		return nil
	}

	err = a.client.CreateCollection(ctx, &qdrant.CreateCollection{
		CollectionName: collectionName,
		VectorsConfig: qdrant.NewVectorsConfig(&qdrant.VectorParams{
			Size:     vectorSize,
			Distance: qdrant.Distance_Cosine,
		}),
	})
	if err != nil {
		return fmt.Errorf("failed to create collection: %w", err)
	}

	log.Printf("Created Qdrant collection: %s", collectionName)
	return nil
}
