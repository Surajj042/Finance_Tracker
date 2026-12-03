"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PublicOffering } from "@/types/nepse";
import { toast } from "sonner";
import { Money } from "@/components/ui/money";

interface IpoClientProps {
  offerings: PublicOffering[];
}

export function IpoClient({ offerings }: IpoClientProps) {
  const [filter, setFilter] = useState<string>("All");
  const [userApplications, setUserApplications] = useState<Record<string, string>>({
    'ipo-2': 'Applied',
    'ipo-4': 'Allotted',
  });

  const filtered = offerings.filter(o => {
    if (filter === "All") return true;
    return o.status === filter;
  });

  const handleStatusToggle = (id: string, currentStatus?: string) => {
    let next = "Applied";
    if (currentStatus === "Applied") next = "Allotted";
    else if (currentStatus === "Allotted") next = "Refunded";
    else if (currentStatus === "Refunded") next = "";

    setUserApplications(prev => {
      const updated = { ...prev };
      if (next) updated[id] = next;
      else delete updated[id];
      return updated;
    });

    if (next) {
      toast.success(`Marked as "${next}"`);
    } else {
      toast.info("Cleared application status");
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Tabs */}
      <div className="bg-muted/60 p-1 rounded-xl border border-border/60 inline-flex items-center gap-1 overflow-x-auto hide-scrollbar">
        {["All", "Open", "Upcoming", "Closed", "Allotted"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
              filter === tab
                ? "bg-background text-foreground shadow-xs border border-border/80 font-medium"
                : "text-muted-foreground hover:text-foreground hover:bg-background/40"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Offerings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((offering) => {
          const appStatus = userApplications[offering.id];
          const isOpen = offering.status === "Open";

          return (
            <Card key={offering.id} className="border-border/80 bg-card space-y-3">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] font-semibold border-border">
                        {offering.type}
                      </Badge>
                      <Badge 
                        className={`text-[10px] font-semibold ${
                          isOpen 
                            ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20" 
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {offering.status}
                      </Badge>
                    </div>
                    <CardTitle className="text-base font-semibold text-foreground tracking-tight mt-1.5">
                      {offering.company}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground font-mono">
                      Ticker: {offering.symbol}
                    </p>
                  </div>

                  {/* Personal Application Tracking Button */}
                  <button
                    type="button"
                    onClick={() => handleStatusToggle(offering.id, appStatus)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      appStatus === "Allotted"
                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                        : appStatus === "Applied"
                        ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        : appStatus === "Refunded"
                        ? "bg-muted text-muted-foreground border-border"
                        : "border-dashed border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {appStatus === "Allotted" ? (
                      <>
                        <CheckCircle2 size={12} />
                        <span>Allotted</span>
                      </>
                    ) : appStatus === "Applied" ? (
                      <>
                        <Clock size={12} />
                        <span>Applied</span>
                      </>
                    ) : appStatus === "Refunded" ? (
                      <span>Not Allotted</span>
                    ) : (
                      <span>Track Application</span>
                    )}
                  </button>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 pt-0">
                <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-card border border-border/50 font-numbers">
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-sans font-semibold">Issue Price</span>
                    <p className="text-sm font-semibold text-foreground"><Money major={offering.price} currency="NPR" numberFormatting="indian" decimalPrecision={0} /></p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-sans font-semibold">Total Units</span>
                    <p className="text-sm font-semibold text-foreground">{offering.units.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-sans font-semibold">Opening Date</span>
                    <p className="text-xs text-muted-foreground font-sans">{offering.openingDate}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-sans font-semibold">Closing Date</span>
                    <p className="text-xs text-muted-foreground font-sans">{offering.closingDate}</p>
                  </div>
                </div>

                <div className="text-[11px] text-muted-foreground flex items-center justify-between pt-1">
                  <span>Issue Manager:</span>
                  <span className="font-medium text-foreground">{offering.issueManager}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

