package medicalrecords

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"log"
	"math"
	"os"
	"os/exec"
	"strconv"
	"strings"

	dicom "github.com/suyashkumar/dicom"
	"github.com/suyashkumar/dicom/pkg/tag"
)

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

func renderDicomPreviewPNGWithLib(raw []byte, frameIndex, brightness, contrast int) ([]byte, error) {
	ds, err := dicom.Parse(bytes.NewReader(raw), int64(len(raw)), nil, dicom.AllowMismatchPixelDataLength())
	if err != nil {
		return nil, fmt.Errorf("parse dicom: %w", err)
	}

	pixelDataElement, err := ds.FindElementByTag(tag.PixelData)
	if err != nil {
		return nil, fmt.Errorf("pixel data not found in DICOM file")
	}

	pixelDataInfo := dicom.MustGetPixelDataInfo(pixelDataElement.Value)
	if len(pixelDataInfo.Frames) == 0 {
		return nil, fmt.Errorf("no DICOM frames found")
	}

	if frameIndex < 0 {
		frameIndex = 0
	}
	if frameIndex >= len(pixelDataInfo.Frames) {
		frameIndex = 0
	}

	frame := pixelDataInfo.Frames[frameIndex]
	img, err := frame.GetImage()
	if err != nil {
		if frame.IsEncapsulated() && len(frame.EncapsulatedData.Data) > 0 {
			jpegData := frame.EncapsulatedData.Data
			altImg, altErr := jpeg.Decode(bytes.NewReader(jpegData))
			if altErr == nil {
				img = altImg
				err = nil
			} else {
				log.Printf("libjpeg fallback failed for frame %d: %v", frameIndex, altErr)
			}
		}
		if err != nil {
			// final fallback: use DCMTK dcm2img for transfer syntaxes Go can't decode (16-bit JPEG, JPEG-LS, etc.)
			altImg, dcmtkErr := renderWithDCMTK(raw, frameIndex)
			if dcmtkErr == nil {
				img = altImg
				err = nil
			} else {
				log.Printf("DCMTK fallback failed for frame %d: %v", frameIndex, dcmtkErr)
			}
		}
		if err != nil {
			return nil, fmt.Errorf("could not convert DICOM frame %d to image: %w", frameIndex, err)
		}
	}

	bounds := img.Bounds()
	log.Printf("DICOM preview frame %d/%d decoded bounds: %v, color model: %T", frameIndex+1, len(pixelDataInfo.Frames), bounds, img)

	normalized := normalizePreviewImageLib(img, brightness, contrast)

	var buf bytes.Buffer
	if err := png.Encode(&buf, normalized); err != nil {
		return nil, fmt.Errorf("could not encode preview PNG: %w", err)
	}

	return buf.Bytes(), nil
}

func normalizePreviewImageLib(src image.Image, brightness, contrast int) image.Image {
	bounds := src.Bounds()
	dst := image.NewNRGBA(bounds)
	if bounds.Empty() {
		return dst
	}

	values := make([]uint16, 0, bounds.Dx()*bounds.Dy())
	var minVal uint16 = 65535
	var maxVal uint16 = 0

	for y := bounds.Min.Y; y < bounds.Max.Y; y++ {
		for x := bounds.Min.X; x < bounds.Max.X; x++ {
			switch g := src.At(x, y).(type) {
			case color.Gray16:
				values = append(values, g.Y)
				if g.Y < minVal {
					minVal = g.Y
				}
				if g.Y > maxVal {
					maxVal = g.Y
				}
			default:
				gray := color.GrayModel.Convert(src.At(x, y)).(color.Gray)
				v := uint16(gray.Y) << 8
				values = append(values, v)
				if v < minVal {
					minVal = v
				}
				if v > maxVal {
					maxVal = v
				}
			}
		}
	}

	if len(values) == 0 {
		return dst
	}

	span := int(maxVal) - int(minVal)
	if span <= 0 {
		span = 1
	}

	contrastF := float64(contrast) / 100.0
	brightnessF := float64(brightness) / 100.0

	idx := 0
	for y := bounds.Min.Y; y < bounds.Max.Y; y++ {
		for x := bounds.Min.X; x < bounds.Max.X; x++ {
			val := values[idx]
			idx++

			normalized := float64(int(val)-int(minVal)) * 255.0 / float64(span)
			normalized = ((normalized - 128.0) * contrastF) + 128.0
			normalized = normalized * brightnessF

			if normalized < 0 {
				normalized = 0
			} else if normalized > 255 {
				normalized = 255
			}

			pixel := uint8(math.Round(normalized))
			dst.SetNRGBA(x, y, color.NRGBA{R: pixel, G: pixel, B: pixel, A: 255})
		}
	}

	return dst
}

func renderWithDCMTK(raw []byte, frameIndex int) (image.Image, error) {
	inFile, err := os.CreateTemp("", "dcm-*.dcm")
	if err != nil {
		return nil, fmt.Errorf("create temp dcm: %w", err)
	}
	defer os.Remove(inFile.Name())
	if _, err := inFile.Write(raw); err != nil {
		inFile.Close()
		return nil, fmt.Errorf("write temp dcm: %w", err)
	}
	inFile.Close()

	outFile, err := os.CreateTemp("", "dcm-*.png")
	if err != nil {
		return nil, fmt.Errorf("create temp png: %w", err)
	}
	defer os.Remove(outFile.Name())
	outFile.Close()

	// DCMTK uses 1-based frame numbering
	frameNum := strconv.Itoa(frameIndex + 1)
	cmd := exec.Command("dcm2img", "+f8", "+on", "--frame", frameNum, inFile.Name(), outFile.Name())
	out, err := cmd.CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("dcm2img failed: %w, output: %s", err, string(out))
	}

	pngBytes, err := os.ReadFile(outFile.Name())
	if err != nil {
		return nil, fmt.Errorf("read dcm2img output: %w", err)
	}
	if len(pngBytes) == 0 {
		return nil, fmt.Errorf("dcm2img produced empty output")
	}

	img, err := png.Decode(bytes.NewReader(pngBytes))
	if err != nil {
		return nil, fmt.Errorf("decode dcm2img PNG: %w", err)
	}
	return img, nil
}
