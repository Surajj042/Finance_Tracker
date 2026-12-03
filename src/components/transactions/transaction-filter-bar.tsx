"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TransactionFilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  isFilterOpen: boolean;
  onToggleFilter: () => void;
  isQuickAddOpen?: boolean;
  onToggleQuickAdd?: () => void;
  accountFilter: string;
  onAccountFilterChange: (val: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (val: string) => void;
  typeFilter: string;
  onTypeFilterChange: (val: string) => void;
  accounts: any[];
  categories: any[];
}

export function TransactionFilterBar({
  searchQuery,
  onSearchChange,
  isFilterOpen,
  onToggleFilter,
  isQuickAddOpen = false,
  onToggleQuickAdd,
  accountFilter,
  onAccountFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  typeFilter,
  onTypeFilterChange,
  accounts,
  categories,
}: TransactionFilterBarProps) {
  return (
    <div className="bg-card/30 border border-border rounded-xl p-4 mb-6 shrink-0 flex flex-col gap-4">
      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search transactions, merchants, or categories..." 
            className="pl-9 bg-background border-border focus-visible:ring-1 focus-visible:ring-primary/50"
          />
        </div>
        {onToggleQuickAdd && (
          <>
            <Button
              type="button"
              variant={isQuickAddOpen ? "secondary" : "outline"}
              className="border-border hidden md:flex items-center gap-1.5 cursor-pointer shrink-0"
              aria-pressed={isQuickAddOpen}
              onClick={onToggleQuickAdd}
            >
              <span aria-hidden="true">⚡</span> Quick Add
            </Button>
            <Button
              type="button"
              variant={isQuickAddOpen ? "secondary" : "outline"}
              size="icon"
              className="border-border md:hidden cursor-pointer shrink-0"
              aria-label="Toggle quick add"
              aria-pressed={isQuickAddOpen}
              title="Quick Add"
              onClick={onToggleQuickAdd}
            >
              <span aria-hidden="true">⚡</span>
            </Button>
          </>
        )}
        <Button 
          variant={isFilterOpen ? "secondary" : "outline"} 
          className="border-border hidden md:flex items-center gap-2 cursor-pointer shrink-0"
          aria-pressed={isFilterOpen}
          onClick={onToggleFilter}
        >
          <Filter size={16} /> Filters
        </Button>
        <Button 
          variant={isFilterOpen ? "secondary" : "outline"} 
          size="icon"
          className="border-border md:hidden cursor-pointer shrink-0"
          aria-label="Toggle filters"
          aria-pressed={isFilterOpen}
          onClick={onToggleFilter}
        >
          <Filter size={16} />
        </Button>
      </div>

      <AnimatePresence>
        {isFilterOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-4 border-t border-border mt-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground uppercase tracking-wider">Account</label>
                <Select value={accountFilter} onValueChange={(val) => onAccountFilterChange(val || "all")}>
                  <SelectTrigger className="bg-background border-border text-base lg:text-sm h-9" aria-label="Filter by account">
                    <SelectValue placeholder="All Accounts">
                      {(val: any) => val === 'all' || !val ? 'All Accounts' : accounts.find(a => a.id === val)?.name || val}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" label="All Accounts">All Accounts</SelectItem>
                    {accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground uppercase tracking-wider">Category</label>
                <Select value={categoryFilter} onValueChange={(val) => onCategoryFilterChange(val || "all")}>
                  <SelectTrigger className="bg-background border-border text-base lg:text-sm h-9" aria-label="Filter by category">
                    <SelectValue placeholder="All Categories">
                      {(val: any) => val === 'all' || !val ? 'All Categories' : categories.find(c => c.id === val)?.name || val}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" label="All Categories">All Categories</SelectItem>
                    {categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground uppercase tracking-wider">Type</label>
                <Select value={typeFilter} onValueChange={(val) => onTypeFilterChange(val || "all")}>
                  <SelectTrigger className="bg-background border-border text-base lg:text-sm h-9" aria-label="Filter by type">
                    <SelectValue placeholder="All Types">
                      {(val: any) => val === 'all' || !val ? 'All Types' : val === 'expense' ? 'Expenses' : val === 'income' ? 'Income' : val === 'transfer' ? 'Transfers' : val === 'iou' ? 'IOUs / Lending' : val}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" label="All Types">All Types</SelectItem>
                    <SelectItem value="expense" label="Expenses">Expenses</SelectItem>
                    <SelectItem value="income" label="Income">Income</SelectItem>
                    <SelectItem value="transfer" label="Transfers">Transfers</SelectItem>
                    <SelectItem value="iou" label="IOUs / Lending">IOUs / Lending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
