import React, { useState, useRef, useEffect } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card } from "@/components/ui/card";
import { MoreVertical, Settings, Trash, Copy } from "lucide-react";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { WidgetConfig, CardSize } from "./types";
import { cn } from "cn";

interface WidgetWrapperProps {
  widget: WidgetConfig;
  isEditing: boolean;
  onRemove: (id: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onConfigure: (widget: WidgetConfig) => void;
  onResize: (id: string, size: CardSize) => void;
  onHeightChange?: (id: string, height: number) => void;
  children: React.ReactNode;
}

const SIZES: CardSize[] = ["small", "medium", "large", "full"];

export function WidgetWrapper({ widget, isEditing, onRemove, onDuplicate, onConfigure, onResize, onHeightChange, children }: WidgetWrapperProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id, disabled: !isEditing });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(widget.height ? { height: `${widget.height}px` } : {})
  };

  // Map size to Tailwind classes for grid
  const sizeClasses = {
    small: "col-span-1 md:col-span-4",
    medium: "col-span-1 md:col-span-6",
    large: "col-span-1 md:col-span-8",
    full: "col-span-1 md:col-span-12",
  };

  const isKpiGroup = widget.type === 'kpi-cards';
  const isSingleKpi = widget.type === 'kpi-balance' || widget.type === 'kpi-spending' || widget.type === 'kpi-income';
  const isDivider = widget.type === 'divider';
  const isSectionHeader = widget.type === 'section-header';
  const isCompact = isKpiGroup || isSingleKpi || widget.type === 'text' || widget.type === 'quick-links' || widget.type === 'milestone-countdown';
  const minHeight = isDivider ? 44 : isSectionHeader ? 50 : isCompact ? 140 : 240;

  const [resizeDirection, setResizeDirection] = useState<string | null>(null);
  const resizeDirectionRef = useRef<string | null>(null);
  
  const cardRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startHeightRef = useRef(0);
  const currentSizeRef = useRef(widget.size);

  useEffect(() => {
    currentSizeRef.current = widget.size;
  }, [widget.size]);

  const handleResizeStart = (e: React.PointerEvent, direction: string, cursor: string) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent dnd-kit from picking this up
    resizeDirectionRef.current = direction;
    setResizeDirection(direction);
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    currentSizeRef.current = widget.size;

    const currentDomHeight = cardRef.current?.getBoundingClientRect().height;
    startHeightRef.current = widget.height || currentDomHeight || minHeight;

    document.body.style.cursor = cursor;
    document.body.style.userSelect = "none";
  };

  useEffect(() => {
    if (!resizeDirection) return;
    
    const handlePointerMove = (e: PointerEvent) => {
      const dir = resizeDirectionRef.current;
      if (!dir) return;

      // Horizontal width resizing
      if (dir.includes('e')) {
        const deltaX = e.clientX - startXRef.current;
        const currentIndex = SIZES.indexOf(currentSizeRef.current);
        let newIndex = currentIndex;
        if (deltaX > 75) {
          newIndex = Math.min(currentIndex + 1, 3);
          startXRef.current = e.clientX;
        } else if (deltaX < -75) {
          newIndex = Math.max(currentIndex - 1, 0);
          startXRef.current = e.clientX;
        }
        if (newIndex !== currentIndex) {
          currentSizeRef.current = SIZES[newIndex];
          onResize(widget.id, SIZES[newIndex]);
        }
      } else if (dir.includes('w')) {
        const deltaX = startXRef.current - e.clientX;
        const currentIndex = SIZES.indexOf(currentSizeRef.current);
        let newIndex = currentIndex;
        if (deltaX > 75) {
          newIndex = Math.min(currentIndex + 1, 3);
          startXRef.current = e.clientX;
        } else if (deltaX < -75) {
          newIndex = Math.max(currentIndex - 1, 0);
          startXRef.current = e.clientX;
        }
        if (newIndex !== currentIndex) {
          currentSizeRef.current = SIZES[newIndex];
          onResize(widget.id, SIZES[newIndex]);
        }
      }
      
      // Vertical height resizing
      if (onHeightChange) {
        if (dir.includes('s')) {
          const deltaY = e.clientY - startYRef.current;
          const newHeight = Math.max(minHeight, Math.round(startHeightRef.current + deltaY));
          onHeightChange(widget.id, newHeight);
        } else if (dir.includes('n')) {
          const deltaY = startYRef.current - e.clientY;
          const newHeight = Math.max(minHeight, Math.round(startHeightRef.current + deltaY));
          onHeightChange(widget.id, newHeight);
        }
      }
    };
    
    const handlePointerUp = () => {
      resizeDirectionRef.current = null;
      setResizeDirection(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [resizeDirection, onResize, onHeightChange, widget.id, minHeight]);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative group/widget flex",
        isDivider ? "min-h-[44px] py-1" : isSectionHeader ? "min-h-[50px] py-1" : isCompact ? "min-h-[160px]" : "min-h-[300px]",
        !widget.height && (isDivider || isSectionHeader ? "h-auto" : "h-full"),
        sizeClasses[widget.size],
        isDragging && "opacity-50 z-50 scale-[1.02]",
        (!!resizeDirection) && "z-50"
      )}
    >
      {(isKpiGroup || isSingleKpi || widget.type === 'text' || isDivider || isSectionHeader) && !isEditing ? (
        <div className="flex flex-col w-full h-full justify-center">
          {isKpiGroup && (
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 px-1">
              {widget.title || "Financial Views"}
            </div>
          )}
          {children}
        </div>
      ) : (
        <Card 
          ref={cardRef}
          className={cn(
            "relative flex flex-col w-full h-full overflow-hidden border-border bg-card shadow-sm transition-shadow hover:shadow-md",
            (isDivider || isSectionHeader) && "border-dashed bg-card/60",
            isEditing && "border-primary/30",
            (!!resizeDirection) && "ring-2 ring-primary ring-offset-1 ring-offset-background"
          )}
        >
          {/* Header - Menu */}
          <div 
            className={cn(
              "flex items-center justify-between",
              (isDivider || isSectionHeader) ? "p-3 pb-1" : "p-4 pb-2",
              isEditing && "cursor-grab active:cursor-grabbing select-none"
            )}
            {...(isEditing ? attributes : {})}
            {...(isEditing ? listeners : {})}
          >
            <div className="flex items-center gap-2">
              <h3 className="font-medium text-xs md:text-sm line-clamp-1">
                {widget.title || (isDivider ? "Divider Line" : "Section Header")}
              </h3>
            </div>
            
            <div className="flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
              {isEditing && (
                <DropdownMenu>
                  <DropdownMenuTrigger className="p-1 rounded-md hover:bg-accent text-muted-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <MoreVertical size={18} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onConfigure(widget)} className="gap-2">
                      <Settings size={14} /> Configure
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDuplicate(widget)} className="gap-2">
                      <Copy size={14} /> Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onRemove(widget.id)} className="gap-2 text-destructive focus:bg-destructive/10">
                      <Trash size={14} /> Remove
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
          
          {/* Widget Content */}
          <div className={cn("flex-1 overflow-hidden flex flex-col relative", (isDivider || isSectionHeader) ? "p-3 pt-1 pb-3" : "p-4 pt-2")}>
            {/* While editing, place a transparent overlay on the content to prevent clicks interfering with drag */}
            {isEditing && !resizeDirection && (
              <div className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing" {...attributes} {...listeners} />
            )} 
            {children}
          </div>

          {/* Invisible Laptop Window-Style Resize Hit Areas (All 8 Directions) */}
          {isEditing && (
            <>
              {/* Edges */}
              <div 
                className="absolute top-2 bottom-2 right-0 w-2 z-30 cursor-ew-resize"
                onPointerDown={(e) => handleResizeStart(e, 'e', 'ew-resize')}
              />
              <div 
                className="absolute top-2 bottom-2 left-0 w-2 z-30 cursor-ew-resize"
                onPointerDown={(e) => handleResizeStart(e, 'w', 'ew-resize')}
              />
              <div 
                className="absolute left-2 right-2 top-0 h-2 z-30 cursor-ns-resize"
                onPointerDown={(e) => handleResizeStart(e, 'n', 'ns-resize')}
              />
              <div 
                className="absolute left-2 right-2 bottom-0 h-2 z-30 cursor-ns-resize"
                onPointerDown={(e) => handleResizeStart(e, 's', 'ns-resize')}
              />

              {/* Corners */}
              <div 
                className="absolute top-0 left-0 w-3.5 h-3.5 z-40 cursor-nwse-resize"
                onPointerDown={(e) => handleResizeStart(e, 'nw', 'nwse-resize')}
              />
              <div 
                className="absolute top-0 right-0 w-3.5 h-3.5 z-40 cursor-nesw-resize"
                onPointerDown={(e) => handleResizeStart(e, 'ne', 'nesw-resize')}
              />
              <div 
                className="absolute bottom-0 left-0 w-3.5 h-3.5 z-40 cursor-nesw-resize"
                onPointerDown={(e) => handleResizeStart(e, 'sw', 'nesw-resize')}
              />
              <div 
                className="absolute bottom-0 right-0 w-3.5 h-3.5 z-40 cursor-nwse-resize"
                onPointerDown={(e) => handleResizeStart(e, 'se', 'nwse-resize')}
              />
            </>
          )}
        </Card>
      )}
    </div>
  );
}
