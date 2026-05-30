package medicalrecords

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"strconv"
	"strings"
)

type dicomPreviewData struct {
	TransferSyntaxUID         string
	LittleEndian              bool
	Rows                      int
	Columns                   int
	SamplesPerPixel           int
	BitsAllocated             int
	BitsStored                int
	PixelRepresentation       int
	PlanarConfiguration       int
	NumberOfFrames            int
	PhotometricInterpretation string
	WindowCenter              *float64
	WindowWidth               *float64
	RescaleSlope              float64
	RescaleIntercept          float64
	PixelData                 []byte
}

type dicomPreviewTagValueRange struct {
	valueOffset int
	valueLength int
}

func renderDicomPreviewPNGFromBytes(raw []byte, brightness, contrast int) ([]byte, error) {
	parsed, err := dicomPreviewParse(raw)
	if err != nil {
		return nil, err
	}

	img, err := dicomPreviewBuildImage(parsed, brightness, contrast)
	if err != nil {
		return nil, err
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, fmt.Errorf("could not encode preview PNG: %w", err)
	}

	return buf.Bytes(), nil
}

func parsePreviewParam(raw string, fallback int) int {
	value := strings.TrimSpace(raw)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	if parsed < 50 {
		return 50
	}
	if parsed > 150 {
		return 150
	}
	return parsed
}

func dicomPreviewParse(raw []byte) (*dicomPreviewData, error) {
	if len(raw) < 8 {
		return nil, fmt.Errorf("pixel data not found in DICOM file")
	}

	transferSyntaxUID := "1.2.840.10008.1.2"
	if len(raw) > 132 && string(raw[128:132]) == "DICM" {
		offset := 132
		for offset+8 <= len(raw) {
			group := dicomPreviewReadUint16At(raw, offset, true)
			if group != 0x0002 {
				break
			}

			element := dicomPreviewReadUint16At(raw, offset+2, true)
			vr := dicomPreviewBytesToString(raw, offset+4, 2)
			longVR := dicomPreviewIsLongVR(vr)
			valueLength := 0
			valueOffset := 0
			if longVR {
				valueLength = int(dicomPreviewReadUint32At(raw, offset+8, true))
				valueOffset = offset + 12
			} else {
				valueLength = int(dicomPreviewReadUint16At(raw, offset+6, true))
				valueOffset = offset + 8
			}
			if element == 0x0010 && valueOffset+valueLength <= len(raw) {
				transferSyntaxUID = dicomPreviewTrimString(dicomPreviewBytesToString(raw, valueOffset, valueLength))
			}
			offset = valueOffset + valueLength
		}
	}

	littleEndian := transferSyntaxUID != "1.2.840.10008.1.2.2"
	explicitVR := transferSyntaxUID != "1.2.840.10008.1.2"

	if dicomPreviewIsCompressedTransferSyntax(transferSyntaxUID) {
		return nil, fmt.Errorf("transfer syntax %s is compressed and is not supported by the current backend preview renderer", transferSyntaxUID)
	}

	rows := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0010, littleEndian, explicitVR), 0)
	columns := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0011, littleEndian, explicitVR), 0)
	samplesPerPixel := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0002, littleEndian, explicitVR), 1)
	bitsAllocated := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0100, littleEndian, explicitVR), 8)
	bitsStored := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0101, littleEndian, explicitVR), 8)
	pixelRepresentation := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0103, littleEndian, explicitVR), 0)
	planarConfiguration := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0006, littleEndian, explicitVR), 0)
	numberOfFrames := dicomPreviewParseIntValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0008, littleEndian, explicitVR), 1)
	photometricInterpretation := strings.ToUpper(dicomPreviewTrimString(dicomPreviewFindTagStringValue(raw, 0x0028, 0x0004, littleEndian, explicitVR)))
	rescaleSlope := dicomPreviewParseFloatValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x1053, littleEndian, explicitVR), 1)
	rescaleIntercept := dicomPreviewParseFloatValue(dicomPreviewFindTagStringValue(raw, 0x0028, 0x1052, littleEndian, explicitVR), 0)

	var windowCenter *float64
	if wc := dicomPreviewFindTagStringValue(raw, 0x0028, 0x1050, littleEndian, explicitVR); wc != "" {
		parsed := dicomPreviewParseFloatValue(wc, 0)
		windowCenter = &parsed
	}

	var windowWidth *float64
	if ww := dicomPreviewFindTagStringValue(raw, 0x0028, 0x1051, littleEndian, explicitVR); ww != "" {
		parsed := dicomPreviewParseFloatValue(ww, 0)
		windowWidth = &parsed
	}

	if rows <= 0 || columns <= 0 {
		return nil, fmt.Errorf("missing DICOM image dimensions")
	}

	pixelRange := dicomPreviewFindTagValueRange(raw, 0x7fe0, 0x0010, littleEndian, explicitVR)
	if pixelRange == nil || pixelRange.valueLength <= 0 {
		return nil, fmt.Errorf("pixel data not found in DICOM file")
	}
	if pixelRange.valueLength == 0xffffffff {
		return nil, fmt.Errorf("compressed DICOM images are not supported yet in the backend preview renderer")
	}
	if pixelRange.valueOffset+pixelRange.valueLength > len(raw) {
		return nil, fmt.Errorf("pixel data not found in DICOM file")
	}

	return &dicomPreviewData{
		TransferSyntaxUID:         transferSyntaxUID,
		LittleEndian:              littleEndian,
		Rows:                      rows,
		Columns:                   columns,
		SamplesPerPixel:           samplesPerPixel,
		BitsAllocated:             bitsAllocated,
		BitsStored:                bitsStored,
		PixelRepresentation:       pixelRepresentation,
		PlanarConfiguration:       planarConfiguration,
		NumberOfFrames:            numberOfFrames,
		PhotometricInterpretation: photometricInterpretation,
		WindowCenter:              windowCenter,
		WindowWidth:               windowWidth,
		RescaleSlope:              rescaleSlope,
		RescaleIntercept:          rescaleIntercept,
		PixelData:                 raw[pixelRange.valueOffset : pixelRange.valueOffset+pixelRange.valueLength],
	}, nil
}

func dicomPreviewBuildImage(data *dicomPreviewData, brightness, contrast int) (image.Image, error) {
	bounds := image.Rect(0, 0, data.Columns, data.Rows)
	img := image.NewGray(bounds)
	pixelsPerFrame := data.Rows * data.Columns
	bytesPerSample := data.BitsAllocated / 8
	if bytesPerSample <= 0 {
		bytesPerSample = 1
	}
	if data.NumberOfFrames <= 0 {
		data.NumberOfFrames = 1
	}

	frameOffset := 0
	if data.NumberOfFrames > 1 && len(data.PixelData) >= pixelsPerFrame*bytesPerSample {
		frameOffset = 0
	}

	for idx := 0; idx < pixelsPerFrame; idx++ {
		sampleOffset := frameOffset + idx*bytesPerSample*dicomPreviewMax(1, data.SamplesPerPixel)
		if sampleOffset+bytesPerSample > len(data.PixelData) {
			break
		}

		var rawValue float64
		signed := data.PixelRepresentation == 1
		if data.SamplesPerPixel > 1 {
			r, g, b := dicomPreviewReadRGBSample(data.PixelData, sampleOffset, bytesPerSample, data.LittleEndian, data.PlanarConfiguration, pixelsPerFrame, data.SamplesPerPixel)
			rawValue = float64((r + g + b) / 3)
		} else if data.BitsAllocated == 8 {
			rawValue = float64(data.PixelData[sampleOffset])
		} else if data.BitsAllocated == 16 {
			if signed {
				rawValue = float64(dicomPreviewReadInt16At(data.PixelData, sampleOffset, data.LittleEndian))
			} else {
				rawValue = float64(dicomPreviewReadUint16At(data.PixelData, sampleOffset, data.LittleEndian))
			}
		} else {
			return nil, fmt.Errorf("unsupported monochrome bit depth: %d", data.BitsAllocated)
		}

		modality := rawValue*data.RescaleSlope + data.RescaleIntercept
		var intensity float64
		if data.WindowCenter != nil && data.WindowWidth != nil && *data.WindowWidth > 1 {
			intensity = dicomPreviewApplyWindowing(modality, *data.WindowCenter, *data.WindowWidth)
		} else {
			intensity = dicomPreviewNormalizeByBitDepth(modality, data.BitsAllocated, data.BitsStored, signed)
		}
		intensity = dicomPreviewApplyDisplayAdjustments(intensity, brightness, contrast)
		if strings.EqualFold(data.PhotometricInterpretation, "MONOCHROME1") {
			intensity = 255 - intensity
		}

		if intensity < 0 {
			intensity = 0
		}
		if intensity > 255 {
			intensity = 255
		}

		img.SetGray(idx%data.Columns, idx/data.Columns, color.Gray{Y: uint8(intensity)})
	}

	return img, nil
}

func dicomPreviewApplyWindowing(rawValue float64, windowCenter float64, windowWidth float64) float64 {
	if windowWidth <= 1 {
		return dicomPreviewClampFloat(rawValue)
	}
	min := windowCenter - 0.5 - (windowWidth-1)/2
	max := windowCenter - 0.5 + (windowWidth-1)/2
	if rawValue <= min {
		return 0
	}
	if rawValue > max {
		return 255
	}
	return dicomPreviewClampFloat((((rawValue - (windowCenter - 0.5)) / (windowWidth - 1)) + 0.5) * 255)
}

func dicomPreviewNormalizeByBitDepth(rawValue float64, bitsAllocated, bitsStored int, signed bool) float64 {
	effectiveBits := bitsStored
	if effectiveBits <= 0 || effectiveBits > bitsAllocated {
		effectiveBits = bitsAllocated
	}
	if effectiveBits <= 8 && !signed {
		return dicomPreviewClampFloat(rawValue)
	}

	var minValue float64
	var maxValue float64
	if signed {
		rangeMax := math.Pow(2, float64(effectiveBits-1))
		minValue = -rangeMax
		maxValue = rangeMax - 1
	} else {
		minValue = 0
		maxValue = math.Pow(2, float64(effectiveBits)) - 1
	}
	if maxValue <= minValue {
		return dicomPreviewClampFloat(rawValue)
	}
	return dicomPreviewClampFloat(((rawValue - minValue) / (maxValue - minValue)) * 255)
}

func dicomPreviewApplyDisplayAdjustments(intensity float64, brightness, contrast int) float64 {
	contrastFactor := float64(contrast) / 100
	brightnessFactor := float64(brightness) / 100
	contrasted := ((intensity - 128) * contrastFactor) + 128
	return dicomPreviewClampFloat(contrasted * brightnessFactor)
}

func dicomPreviewClampFloat(value float64) float64 {
	if value < 0 {
		return 0
	}
	if value > 255 {
		return 255
	}
	return value
}

func dicomPreviewReadRGBSample(raw []byte, sampleOffset, bytesPerSample int, littleEndian bool, planarConfiguration, pixelsPerFrame, samplesPerPixel int) (int, int, int) {
	readChannel := func(offset int) int {
		if offset+bytesPerSample > len(raw) {
			return 0
		}
		if bytesPerSample == 1 {
			return int(raw[offset])
		}
		if littleEndian {
			return int(dicomPreviewReadUint16At(raw, offset, true))
		}
		return int(dicomPreviewReadUint16At(raw, offset, false))
	}

	if planarConfiguration == 1 {
		planeSize := pixelsPerFrame * bytesPerSample
		return readChannel(sampleOffset), readChannel(sampleOffset + planeSize), readChannel(sampleOffset + (planeSize * 2))
	}

	return readChannel(sampleOffset), readChannel(sampleOffset + bytesPerSample), readChannel(sampleOffset + (2 * bytesPerSample))
}

func dicomPreviewReadInt16At(raw []byte, offset int, littleEndian bool) int16 {
	if offset+2 > len(raw) {
		return 0
	}
	if littleEndian {
		return int16(uint16(raw[offset]) | uint16(raw[offset+1])<<8)
	}
	return int16(uint16(raw[offset])<<8 | uint16(raw[offset+1]))
}

func dicomPreviewIsLongVR(vr string) bool {
	switch strings.ToUpper(strings.TrimSpace(vr)) {
	case "OB", "OD", "OF", "OL", "OV", "OW", "SQ", "UC", "UR", "UT", "UN":
		return true
	default:
		return false
	}
}

func dicomPreviewFindTagStringValue(raw []byte, group, element uint16, littleEndian, explicitVR bool) string {
	rng := dicomPreviewFindTagValueRange(raw, group, element, littleEndian, explicitVR)
	if rng == nil || rng.valueLength <= 0 || rng.valueOffset+rng.valueLength > len(raw) {
		return ""
	}
	return dicomPreviewTrimString(dicomPreviewBytesToString(raw, rng.valueOffset, rng.valueLength))
}

func dicomPreviewFindTagValueRange(raw []byte, group, element uint16, littleEndian, explicitVR bool) *dicomPreviewTagValueRange {
	patterns := [][]byte{dicomPreviewMakeTagPattern(group, element, littleEndian), dicomPreviewMakeTagPattern(group, element, !littleEndian)}
	for _, pattern := range patterns {
		index := dicomPreviewFindPatternIndex(raw, pattern)
		if index < 0 {
			continue
		}

		if explicitVR {
			if index+8 > len(raw) {
				continue
			}
			vr := dicomPreviewBytesToString(raw, index+4, 2)
			longVR := dicomPreviewIsLongVR(vr)
			var valueLength int
			var valueOffset int
			if longVR {
				valueLength = int(dicomPreviewReadUint32At(raw, index+8, littleEndian))
				valueOffset = index + 12
			} else {
				valueLength = int(dicomPreviewReadUint16At(raw, index+6, littleEndian))
				valueOffset = index + 8
			}
			if valueLength <= 0 || valueOffset+valueLength > len(raw) || uint32(valueLength) == 0xffffffff {
				continue
			}
			return &dicomPreviewTagValueRange{valueOffset: valueOffset, valueLength: valueLength}
		}

		if index+8 > len(raw) {
			continue
		}
		valueLength := int(dicomPreviewReadUint32At(raw, index+4, littleEndian))
		valueOffset := index + 8
		if valueLength <= 0 || valueOffset+valueLength > len(raw) || uint32(valueLength) == 0xffffffff {
			continue
		}
		return &dicomPreviewTagValueRange{valueOffset: valueOffset, valueLength: valueLength}
	}
	return nil
}

func dicomPreviewMakeTagPattern(group, element uint16, littleEndian bool) []byte {
	bytes := make([]byte, 4)
	if littleEndian {
		bytes[0] = byte(element & 0xff)
		bytes[1] = byte((element >> 8) & 0xff)
		bytes[2] = byte(group & 0xff)
		bytes[3] = byte((group >> 8) & 0xff)
	} else {
		bytes[0] = byte((group >> 8) & 0xff)
		bytes[1] = byte(group & 0xff)
		bytes[2] = byte((element >> 8) & 0xff)
		bytes[3] = byte(element & 0xff)
	}
	return bytes
}

func dicomPreviewFindPatternIndex(raw []byte, pattern []byte) int {
	if len(pattern) == 0 || len(raw) < len(pattern) {
		return -1
	}
	for i := 0; i <= len(raw)-len(pattern); i++ {
		match := true
		for j := 0; j < len(pattern); j++ {
			if raw[i+j] != pattern[j] {
				match = false
				break
			}
		}
		if match {
			return i
		}
	}
	return -1
}

func dicomPreviewReadUint16At(raw []byte, offset int, littleEndian bool) uint16 {
	if offset+2 > len(raw) {
		return 0
	}
	if littleEndian {
		return uint16(raw[offset]) | uint16(raw[offset+1])<<8
	}
	return uint16(raw[offset])<<8 | uint16(raw[offset+1])
}

func dicomPreviewReadUint32At(raw []byte, offset int, littleEndian bool) uint32 {
	if offset+4 > len(raw) {
		return 0
	}
	if littleEndian {
		return uint32(raw[offset]) | uint32(raw[offset+1])<<8 | uint32(raw[offset+2])<<16 | uint32(raw[offset+3])<<24
	}
	return uint32(raw[offset])<<24 | uint32(raw[offset+1])<<16 | uint32(raw[offset+2])<<8 | uint32(raw[offset+3])
}

func dicomPreviewBytesToString(raw []byte, offset, length int) string {
	if offset < 0 || length <= 0 || offset+length > len(raw) {
		return ""
	}
	return string(raw[offset : offset+length])
}

func dicomPreviewTrimString(value string) string {
	return strings.Trim(strings.TrimSpace(value), "\x00 ")
}

func dicomPreviewParseIntValue(raw string, fallback int) int {
	value := dicomPreviewTrimString(raw)
	if value == "" {
		return fallback
	}
	parts := strings.Split(value, "\\")
	parsed, err := strconv.Atoi(strings.TrimSpace(parts[0]))
	if err != nil {
		return fallback
	}
	return parsed
}

func dicomPreviewParseFloatValue(raw string, fallback float64) float64 {
	value := dicomPreviewTrimString(raw)
	if value == "" {
		return fallback
	}
	parts := strings.Split(value, "\\")
	parsed, err := strconv.ParseFloat(strings.TrimSpace(parts[0]), 64)
	if err != nil {
		return fallback
	}
	return parsed
}

func dicomPreviewIsCompressedTransferSyntax(uid string) bool {
	switch strings.TrimSpace(uid) {
	case "1.2.840.10008.1.2", "1.2.840.10008.1.2.1", "1.2.840.10008.1.2.2":
		return false
	default:
		return true
	}
}

func dicomPreviewMax(a, b int) int {
	if a > b {
		return a
	}
	return b
}
