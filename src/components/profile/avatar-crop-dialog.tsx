"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ZoomIn, ZoomOut, RotateCcw, Loader2, Move } from "lucide-react";
import { toast } from "sonner";

interface AvatarCropDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageSrc: string;
  onApply: (croppedDataUrl: string) => Promise<void> | void;
}

const CROP_DIAMETER = 240; // Diameter of the circle crop region in pixels
const OUTPUT_SIZE = 400; // Output squared canvas resolution

export function AvatarCropDialog({
  open,
  onOpenChange,
  imageSrc,
  onApply,
}: AvatarCropDialogProps) {
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const dragStartRef = useRef({ x: 0, y: 0 });
  const posStartRef = useRef({ x: 0, y: 0 });

  // Load natural dimensions of the image
  useEffect(() => {
    if (!imageSrc || !open) return;
    const img = new window.Image();
    img.onload = () => {
      setNaturalSize({
        width: img.naturalWidth || CROP_DIAMETER,
        height: img.naturalHeight || CROP_DIAMETER,
      });
      setPosition({ x: 0, y: 0 });
      setZoom(1);
    };
    img.onerror = () => {
      // Fallback dimensions if image load fails
      setNaturalSize({ width: CROP_DIAMETER, height: CROP_DIAMETER });
    };
    img.src = imageSrc;
  }, [imageSrc, open]);

  // Compute base dimensions that cover CROP_DIAMETER
  const aspect = naturalSize.width / (naturalSize.height || 1);
  let baseWidth = CROP_DIAMETER;
  let baseHeight = CROP_DIAMETER;
  if (aspect >= 1) {
    baseHeight = CROP_DIAMETER;
    baseWidth = CROP_DIAMETER * aspect;
  } else {
    baseWidth = CROP_DIAMETER;
    baseHeight = CROP_DIAMETER / aspect;
  }

  const renderedWidth = baseWidth * zoom;
  const renderedHeight = baseHeight * zoom;

  // Max drag limits to keep the circle covered without empty borders
  const maxDeltaX = Math.max(0, (renderedWidth - CROP_DIAMETER) / 2);
  const maxDeltaY = Math.max(0, (renderedHeight - CROP_DIAMETER) / 2);

  // Re-clamp position if zoom decreases
  useEffect(() => {
    if (!naturalSize.width || !naturalSize.height) return;
    setPosition((prev) => ({
      x: Math.min(maxDeltaX, Math.max(-maxDeltaX, prev.x)),
      y: Math.min(maxDeltaY, Math.max(-maxDeltaY, prev.y)),
    }));
  }, [zoom, maxDeltaX, maxDeltaY, naturalSize.width, naturalSize.height]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    posStartRef.current = { ...position };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;
    const nextX = posStartRef.current.x + deltaX;
    const nextY = posStartRef.current.y + deltaY;

    setPosition({
      x: Math.min(maxDeltaX, Math.max(-maxDeltaX, nextX)),
      y: Math.min(maxDeltaY, Math.max(-maxDeltaY, nextY)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((prev) => Math.min(3, Math.max(1, prev - e.deltaY * 0.002)));
  };

  const handleReset = () => {
    setPosition({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleApply = async () => {
    setIsApplying(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Failed to load image for cropping"));
          img.src = imageSrc;
        });

        const k = OUTPUT_SIZE / CROP_DIAMETER;
        const exportWidth = renderedWidth * k;
        const exportHeight = renderedHeight * k;
        const exportX = OUTPUT_SIZE / 2 + position.x * k - exportWidth / 2;
        const exportY = OUTPUT_SIZE / 2 + position.y * k - exportHeight / 2;

        ctx.drawImage(img, exportX, exportY, exportWidth, exportHeight);
        const croppedUrl = canvas.toDataURL("image/jpeg", 0.92);
        await onApply(croppedUrl);
      } else {
        // Fallback for environments without canvas 2d context
        await onApply(imageSrc);
      }

      onOpenChange(false);
    } catch {
      toast.error("Failed to crop image");
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-background border border-border p-6 rounded-2xl shadow-2xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-semibold flex items-center gap-2">
            <Move size={18} className="text-primary" />
            Adjust Profile Picture
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Click and drag to reposition your photo. Use the slider or scroll to zoom.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 flex flex-col items-center">
          {/* Crop Viewport */}
          <div
            data-testid="avatar-crop-viewport"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className={`relative size-[280px] sm:size-[300px] overflow-hidden rounded-2xl bg-neutral-950 flex items-center justify-center select-none touch-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {imageSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  width: `${renderedWidth}px`,
                  height: `${renderedHeight}px`,
                  transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
                  maxWidth: "none",
                  pointerEvents: "none",
                }}
                className="transition-transform duration-75 select-none"
              />
            )}

            {/* Circular Aperture Overlay */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="rounded-full border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
                style={{ width: `${CROP_DIAMETER}px`, height: `${CROP_DIAMETER}px` }}
              />
            </div>

            {/* Center Hint */}
            <div className="absolute bottom-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-xs text-[10px] text-white/80 pointer-events-none">
              Drag to adjust
            </div>
          </div>

          {/* Zoom & Reset Controls */}
          <div className="w-full mt-4 space-y-2">
            <div className="flex items-center gap-3 px-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))}
                title="Zoom out"
              >
                <ZoomOut size={16} />
              </Button>

              <input
                type="range"
                min="1"
                max="3"
                step="0.02"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                aria-label="Zoom photo"
                className="flex-1 h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-primary"
              />

              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
                title="Zoom in"
              >
                <ZoomIn size={16} />
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1"
                onClick={handleReset}
                title="Reset position and zoom"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isApplying}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isApplying}
            onClick={handleApply}
            className="bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer min-w-20"
          >
            {isApplying ? (
              <>
                <Loader2 size={14} className="animate-spin mr-1.5" />
                Saving…
              </>
            ) : (
              "Apply"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
