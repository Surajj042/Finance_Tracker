import React from "react";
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
import { Button } from "@/components/ui/button";
import { WidgetConfig, CardSize } from "./types";
import { cn } from "cn";

interface WidgetWrapperProps {
  widget: WidgetConfig;
  isEditing: boolean;
  onRemove: (id: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onConfigure: (widget: WidgetConfig) => void;
  onResize: (id: string, size: CardSize) => void;
  children: React.ReactNode;
}

export function WidgetWrapper({ widget, isEditing, onRemove, onDuplicate, onConfigure, onResize, children }: WidgetWrapperProps) {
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
  };

  // Map size to Tailwind classes for grid
  const sizeClasses = {
    small: "col-span-1 md:col-span-4",
    medium: "col-span-1 md:col-span-6",
    large: "col-span-1 md:col-span-8",
    full: "col-span-1 md:col-span-12",
  };

  const sizes: { label: string; value: CardSize }[] = [
    { label: "S", value: "small" },
    { label: "M", value: "medium" },
    { label: "L", value: "large" },
    { label: "Full", value: "full" },
  ];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative group flex h-full min-h-[300px]",
        sizeClasses[widget.size],
        isDragging && "opacity-50 z-50 scale-[1.02]"
      )}
      {...attributes}
      {...listeners}
    >
      <Card 
        className={cn(
          "flex flex-col w-full h-full overflow-hidden border-border bg-card shadow-sm transition-shadow hover:shadow-md",
          isEditing && "cursor-grab active:cursor-grabbing border-primary/30"
        )}
      >
        {/* Header - Menu */}
        <div className="flex items-center justify-between p-4 pb-2">
          <div className="flex items-center gap-2">
            <h3 className="font-medium text-sm md:text-base line-clamp-1">{widget.title}</h3>
          </div>
          
          <div className="flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
            {isEditing && (
              <>
                <div className="flex items-center gap-1 mr-2 bg-accent/50 p-1 rounded-md border border-border">
                  {sizes.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => onResize(widget.id, s.value)}
                      className={cn(
                        "px-2 py-0.5 text-xs font-medium rounded transition-colors",
                        widget.size === s.value
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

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
              </>
            )}
          </div>
        </div>
        
        {/* Widget Content */}
        <div className="flex-1 p-4 pt-2 overflow-hidden flex flex-col relative">
          {/* While editing, place a transparent overlay on the content to prevent clicks interfering with drag */}
          {isEditing && <div className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing" />} 
          {children}
        </div>
      </Card>
    </div>
  );
}
