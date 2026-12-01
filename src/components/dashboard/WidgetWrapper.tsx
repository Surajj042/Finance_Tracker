import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card } from "@/components/ui/card";
import { MoreVertical, Settings, Trash, Copy, ArrowUpRight, ChevronRight, GripVertical, MoveDiagonal } from "lucide-react";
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
  promotePhone?: boolean;
  promoteTablet?: boolean;
  children: React.ReactNode;
}

const COMPACT_HALF_TYPES = new Set([
  "kpi-balance", "kpi-spending", "kpi-income", "single-kpi",
  "quick-links", "milestone-countdown", "text",
]);

function markOddRunLeads(widgets: WidgetConfig[], isHalf: (w: WidgetConfig) => boolean): Set<string> {
  const promoted = new Set<string>();
  let runStart = -1;
  for (let i = 0; i <= widgets.length; i++) {
    if (i < widgets.length && isHalf(widgets[i])) {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      const len = i - runStart;
      if (len >= 3 && len % 2 === 1) promoted.add(widgets[runStart].id);
      runStart = -1;
    }
  }
  return promoted;
}

/**
 * Returns widget IDs whose leading card should expand to full width below `lg`
 * when an odd (3+) run of half-width cards would otherwise leave an orphan.
 */
export function getPromotedFullIds(widgets: WidgetConfig[]): {
  promotePhone: Set<string>;
  promoteTablet: Set<string>;
} {
  return {
    promotePhone: markOddRunLeads(widgets, w => w.size === "small" && COMPACT_HALF_TYPES.has(w.type)),
    promoteTablet: markOddRunLeads(widgets, w => w.size === "small" || w.size === "medium"),
  };
}

const SIZES: CardSize[] = ["small", "medium", "large", "full"];

export function getWidgetTarget(widget: WidgetConfig): { href: string; label: string } | null {
  switch (widget.type) {
    case 'kpi-balance':
      return { href: '/dashboard/accounts', label: 'Accounts' };
    case 'kpi-spending':
      return { href: '/dashboard/transactions', label: 'Transactions' };
    case 'kpi-income':
      return { href: '/dashboard/reports', label: 'Reports' };
    case 'single-kpi': {
      const metric = widget.settings?.metric;
      if (metric === 'spending') return { href: '/dashboard/transactions', label: 'Transactions' };
      if (metric === 'income') return { href: '/dashboard/reports', label: 'Reports' };
      return { href: '/dashboard/accounts', label: 'Accounts' };
    }
    case 'cash-flow':
      return { href: '/dashboard/reports', label: 'Financial Reports' };
    case 'recent-transactions':
      return { href: '/dashboard/transactions', label: 'Transactions' };
    case 'category-spending':
    case 'category-breakdown-bars':
      return { href: '/dashboard/budgets', label: 'Budgets' };
    case 'active-goals':
    case 'goal-card':
    case 'milestone-countdown':
      return { href: '/dashboard/goals', label: 'Goals' };
    case 'net-worth':
    case 'savings-rate':
    case 'income-vs-expenses':
    case 'insights':
    case 'summary':
    case 'bar-chart':
    case 'pie-chart':
    case 'donut-chart':
      return { href: '/dashboard/reports', label: 'Reports' };
    case 'nepse-ticker':
      return { href: '/dashboard/investments', label: 'NEPSE' };
    case 'portfolio-top-holdings':
    case 'portfolio-holdings':
      return { href: '/dashboard/investments/portfolios', label: 'Portfolios' };
    case 'quick-add':
      return { href: '/dashboard/transactions', label: 'Transactions' };
    case 'one-tap-presets':
      return { href: '/dashboard/transactions?tab=presets', label: 'Presets' };
    case 'cycle-progress':
      return { href: '/dashboard/budgets', label: 'Budgets' };
    default:
      return null;
  }
}

export function WidgetWrapper({
  widget,
  isEditing,
  onRemove,
  onDuplicate,
  onConfigure,
  onResize,
  onHeightChange,
  promotePhone = false,
  promoteTablet = false,
  children,
}: WidgetWrapperProps) {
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

  // Map size to Tailwind classes for grid — three tiers:
  //   phones (<md):    2-col grid; compact "small" widgets go half-width (except odd-run leads)
  //   tablets (md):    roomy 2-up grid (6/12), promoting odd-run leads to 12/12 so 3-card rows render 1+2
  //   desktop (lg+):   the 12-col dashboard grid
  const halfOnMobile = widget.size === "small" && COMPACT_HALF_TYPES.has(widget.type) && !promotePhone;
  const tabletColSpan = promoteTablet ? "md:col-span-12" : "md:col-span-6";
  const sizeClasses = {
    // Half-width compact cards need ~160px to stay legible; at 320px phones
    // they go full-width and only split into two columns from 380px up.
    small: cn(halfOnMobile ? "col-span-2 min-[380px]:col-span-1" : "col-span-2", tabletColSpan, "lg:col-span-4"),
    medium: cn("col-span-2", tabletColSpan, "lg:col-span-6"),
    large: "col-span-2 md:col-span-12 lg:col-span-8",
    full: "col-span-2 md:col-span-12 lg:col-span-12",
  };

  const isKpiGroup = widget.type === 'kpi-cards';
  const isSingleKpi = widget.type === 'kpi-balance' || widget.type === 'kpi-spending' || widget.type === 'kpi-income';
  const isDivider = widget.type === 'divider';
  const isSectionHeader = widget.type === 'section-header';
  const isUtilityStrip = widget.type === 'quick-add' || widget.type === 'one-tap-presets' || widget.type === 'cycle-progress';
  const isCompact = isKpiGroup || isSingleKpi || widget.type === 'text' || widget.type === 'quick-links' || widget.type === 'milestone-countdown';
  const minHeight = isDivider ? 44 : isSectionHeader ? 50 : isUtilityStrip ? 88 : isCompact ? 140 : 240;
  const target = getWidgetTarget(widget);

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
        isDivider ? "min-h-[44px] py-1" : isSectionHeader ? "min-h-[50px] py-1" : isUtilityStrip ? "min-h-0" : isCompact ? "min-h-[160px]" : "min-h-[300px]",
        !widget.height && (isDivider || isSectionHeader || (isUtilityStrip && !isEditing) ? "h-auto" : "h-full"),
        sizeClasses[widget.size],
        isDragging && "opacity-50 z-50 scale-[1.02]",
        (!!resizeDirection) && "z-50"
      )}
    >
      {(isKpiGroup || isSingleKpi || widget.type === 'text' || isDivider || isSectionHeader || isUtilityStrip) && !isEditing ? (
        <div className={cn("flex flex-col w-full justify-center", isUtilityStrip ? "h-auto" : "h-full")}>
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
            "relative flex flex-col w-full h-full overflow-hidden border-border bg-card shadow-sm transition-all duration-200",
            !isEditing && target && "hover:border-primary/40 hover:shadow-md",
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
            <div className="flex items-center gap-2 min-w-0">
              {isEditing && (
                <GripVertical size={14} className="text-muted-foreground/70 shrink-0 cursor-grab active:cursor-grabbing" aria-hidden />
              )}
              {!isEditing && target ? (
                <Link
                  href={target.href}
                  className="group/title inline-flex items-center gap-1.5 font-medium text-xs md:text-sm text-foreground hover:text-primary transition-colors cursor-pointer"
                  title={`View ${target.label} in more detail`}
                >
                  <span className="line-clamp-1">{widget.title || (isDivider ? "Divider Line" : "Section Header")}</span>
                  <ArrowUpRight size={13} className="text-muted-foreground/50 group-hover/title:text-primary group-hover/title:translate-x-0.5 group-hover/title:-translate-y-0.5 transition-all" />
                </Link>
              ) : (
                <h3 className="font-medium text-xs md:text-sm line-clamp-1">
                  {widget.title || (isDivider ? "Divider Line" : "Section Header")}
                </h3>
              )}
            </div>
            
            <div className="flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
              {!isEditing && target && (
                <Link
                  href={target.href}
                  className="text-[11px] font-medium text-muted-foreground/70 hover:text-primary flex items-center gap-0.5 py-0.5 px-1.5 rounded-md hover:bg-primary/10 transition-colors"
                  title={`View ${target.label} in more detail`}
                >
                  <span className="hidden sm:inline">{target.label}</span>
                  <ChevronRight size={13} />
                </Link>
              )}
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
            {/* While editing, place a transparent overlay on the content to prevent clicks interfering with drag.
                Desktop-only: on phones the customize sheet is the editor, and this overlay would block scrolling. */}
            {isEditing && !resizeDirection && (
              <div className="hidden md:block absolute inset-0 z-10 cursor-grab active:cursor-grabbing" {...attributes} {...listeners} />
            )}
            {children}
          </div>

          {/* Single visible corner resize handle (Grafana-style). All 8 invisible
              edge strips are gone — grabbing anywhere else drags the card, so
              left/top drags reorder instead of silently resizing. */}
          {isEditing && (
            <div
              className="absolute bottom-0 right-0 z-30 w-4 h-4 cursor-nwse-resize rounded-tl-lg bg-accent/70 hover:bg-accent text-muted-foreground hover:text-foreground flex items-end justify-end p-0.5 transition-colors"
              onPointerDown={(e) => handleResizeStart(e, 'se', 'nwse-resize')}
              title="Drag to resize"
            >
              <MoveDiagonal size={11} />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
