package vector

import (
	"context"
	"fmt"
	"strings"

	"github.com/qdrant/go-client/qdrant"
)

type Point struct {
	ID      string
	Vector  []float32
	Payload map[string]*qdrant.Value
}

func (a *VectorAdapter) Upsert(ctx context.Context, collectionName string, points []Point) error {
	qdrantPoints := make([]*qdrant.PointStruct, 0, len(points))

	for _, p := range points {
		pointID := &qdrant.PointId{
			PointIdOptions: &qdrant.PointId_Uuid{
				Uuid: p.ID,
			},
		}

		qdrantPoints = append(qdrantPoints, &qdrant.PointStruct{
			Id:      pointID,
			Vectors: qdrant.NewVectors(p.Vector...),
			Payload: p.Payload,
		})
	}

	_, err := a.client.Upsert(ctx, &qdrant.UpsertPoints{
		CollectionName: collectionName,
		Points:         qdrantPoints,
	})

	if err != nil {
		return fmt.Errorf("qdrant upsert error: %w", err)
	}

	return nil
}

func (a *VectorAdapter) DeleteByFilter(ctx context.Context, collectionName string, filter *qdrant.Filter) error {
	_, err := a.client.Delete(ctx, &qdrant.DeletePoints{
		CollectionName: collectionName,
		Points:         qdrant.NewPointsSelectorFilter(filter),
	})

	if err != nil {
		return fmt.Errorf("qdrant delete error: %w", err)
	}

	return nil
}

func (a *VectorAdapter) Search(ctx context.Context, collectionName string, queryVector []float32, limit uint64, filter *qdrant.Filter) ([]*qdrant.ScoredPoint, error) {
	searchResult, err := a.client.Query(ctx, &qdrant.QueryPoints{
		CollectionName: collectionName,
		Query:          qdrant.NewQuery(queryVector...),
		Filter:         filter,
		Limit:          &limit,
		WithPayload:    qdrant.NewWithPayload(true),
	})

	if err != nil {
		return nil, fmt.Errorf("qdrant search error: %w", err)
	}

	return searchResult, nil
}

func BuildPayload(fields map[string]interface{}) (map[string]*qdrant.Value, error) {
	payload := make(map[string]*qdrant.Value, len(fields))
	for key, value := range fields {
		if strings.TrimSpace(key) == "" || value == nil {
			continue
		}

		payloadValue, err := qdrant.NewValue(value)
		if err != nil {
			return nil, fmt.Errorf("invalid payload field %q: %w", key, err)
		}

		payload[key] = payloadValue
	}

	return payload, nil
}
