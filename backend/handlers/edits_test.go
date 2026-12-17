package handlers

import (
	"math"
	"strings"
	"testing"

	"patternapp/backend/draft"
)

func TestCheckEdits(t *testing.T) {
	ok := []draft.PieceEdit{{Piece: "Sleeve", Nodes: []draft.NodeEdit{{I: 0, Dy: -1, Out: &[2]float64{2, 0}}}}}
	if msg := checkEdits(ok); msg != "" {
		t.Errorf("a normal edit was refused: %s", msg)
	}
	for name, edits := range map[string][]draft.PieceEdit{
		"negative point": {{Piece: "Sleeve", Nodes: []draft.NodeEdit{{I: -1}}}},
		"too far":        {{Piece: "Sleeve", Nodes: []draft.NodeEdit{{I: 0, Dx: 61}}}},
		"not a number":   {{Piece: "Sleeve", Nodes: []draft.NodeEdit{{I: 0, In: &[2]float64{math.NaN(), 0}}}}},
		"too many":       make([]draft.PieceEdit, maxEditPieces+1),
	} {
		if msg := checkEdits(edits); msg == "" {
			t.Errorf("%s: accepted", name)
		} else if strings.TrimSpace(msg) == "" {
			t.Errorf("%s: empty message", name)
		}
	}
}
