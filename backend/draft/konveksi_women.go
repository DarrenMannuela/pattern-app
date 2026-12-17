package draft

import "math"

// THE SHOP'S UNIFORM FOR WOMEN. Dad's paper patterns are the men's uniform;
// there is no women's paper yet. The women's version keeps everything that
// makes it the shop's uniform (the short sleeve's round cap and straight 4cm
// hem, the stand collar, the hidden placket and its 2.5 + 2.5 front edge,
// the 0.5cm seams and 1.5cm hem) and swaps the body for the Bunka women's
// fitted block the classic women's shirt is drafted on (fitted.go): a bust
// dart, waist shaping, a narrower shoulder and a shorter length. Sized by a
// women's chart, M = 0, 4cm of bust a size, the way women's charts grade.
// Drafted from the pattern books, not from Dad's paper: to be checked
// against a real women's uniform when there is one.
const (
	kWBustM      = 88.0 // body: bust, waist and hip on size M
	kWWaistM     = 70.0
	kWHipM       = 94.0
	kWBodyStep   = 4.0  // per size, bust, waist and hip alike
	kWEase       = 8.0  // a uniform blouse, semi-fitted: 96 finished on M
	kWNeckM      = 35.0 // neck round, +0.5 a size
	kWShoulderM  = 12.5 // shoulder seam, +0.3 a size
	kWBackWaistM = 38.0 // nape to waist, +0.5 a size
	kWLengthM    = 64.0 // nape to hem, +1 a size
	kWUpperArmM  = 27.0 // upper arm round, +1 a size
	kWSleeveEase = 9.0  // the shop's sleeve is roomy: 36 across on M
	kWSleeveHem  = 4.0  // the sleeve hem is this much narrower than its width
	kWSleeveLenM = 22.0 // cap top to hem, +0.5 a size
)

// womensStep is a size's place on the women's chart (M = 0): its label's
// place, or for a size given by measurements, its bust.
func womensStep(label string, m Measurements) float64 {
	if i, ok := KonveksiSizeStep(label); ok {
		return float64(i)
	}
	if m.Bust > 0 {
		return clamp((m.Bust-kWBustM)/kWBodyStep, kMinStep, kMaxStep)
	}
	return 0
}

// konveksiWomensBody drafts the front and back for the women's uniform, and
// the measurements the sleeve and collar are fitted to.
func konveksiWomensBody(label string, m Measurements, opts ShirtOptions) (front, back Piece, frontArm, backArm, frontNeck, backNeck float64, g konveksiGeom, sleeveLen float64) {
	i := womensStep(label, m)
	bust := kWBustM + kWBodyStep*i
	waist := kWWaistM + kWBodyStep*i
	hip := kWHipM + kWBodyStep*i
	length := kWLengthM + i
	if _, onChart := KonveksiSizeStep(label); !onChart && m.ShirtLength > 0 {
		length = m.ShirtLength
	}
	dart := opts.DartPosition
	if dart == "" {
		dart = "side" // a bust dart from the side seam, as women's uniform shirts are made
	}
	spec := fittedSpec{
		bust:         bust,
		qBust:        bust/4 + kWEase/4,
		qWaist:       waist/4 + kWEase/4,
		qHip:         hip/4 + kWEase/4,
		scye:         shirtScye(bust),
		neckW:        (kWNeckM + 0.5*i) / 5,
		shoulderLen:  kWShoulderM + 0.3*i,
		waistLen:     kWBackWaistM + 0.5*i,
		length:       length,
		dartPosition: dart,
		shirttail:    opts.HemStyle != "straight" && opts.HemStyle != "",
	}
	front, frontArm, frontNeck = draftFittedFront(spec)
	_, back, backArm, backNeck = draftFittedBack(spec, false)
	for _, p := range []*Piece{&front, &back} {
		p.SeamAllow, p.HemAllow = kSeamAllow, kHemAllow
	}
	bicep := kWUpperArmM + i + kWSleeveEase
	g = konveksiGeom{
		neckW:       spec.neckW,
		frontUnderY: spec.scye,
		halfBicep:   bicep / 2,
		halfHem:     (bicep - kWSleeveHem) / 2,
	}
	return front, back, frontArm, backArm, frontNeck, backNeck, g, math.Max(15, kWSleeveLenM+0.5*i)
}
