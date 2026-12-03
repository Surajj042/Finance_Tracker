import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { apiGet, apiPost } from '@/lib/api/server';
import type { Category } from '@/types/finance';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveCategory } from "@/app/dashboard/actions";
import { CategoriesListClient } from "@/components/settings/CategoriesListClient";
import { Plus } from "lucide-react";

export default async function SettingsCategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Backend seeds the 12 defaults when the user has none.
  let dbCategories = await apiPost<Category[]>('/categories/ensure-defaults');
  if (dbCategories.length === 0) {
    dbCategories = await apiGet<Category[]>('/categories');
  }

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Categories Management
          </h1>
          <p className="text-muted-foreground text-sm">
            Organize transactions into custom income streams, expense envelopes, and budget allocation tags.
          </p>
        </div>
      </div>

      {/* Add Category Card */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Create Custom Category</CardTitle>
          <CardDescription className="text-xs">
            Add a new envelope category to track specific spending habits or revenue streams.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={async (formData: FormData) => {
            "use server";
            await saveCategory(formData);
          }} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="create-category-name" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Category Name
              </label>
              <Input 
                id="create-category-name"
                name="name" 
                placeholder="e.g. Health & Fitness, Freelance, SaaS Subs" 
                required 
                className="h-10 rounded-xl bg-background border-border text-base lg:text-sm px-3.5" 
              />
            </div>
            <div className="w-full sm:w-52 space-y-1.5">
              <label htmlFor="create-category-type" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Category Type
              </label>
              <Select name="type" defaultValue="expense" required>
                <SelectTrigger id="create-category-type" className="h-10 rounded-xl bg-background border-border text-base lg:text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense Envelope</SelectItem>
                  <SelectItem value="income">Income Stream</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="h-10 rounded-xl px-4 w-full sm:w-auto shadow-xs cursor-pointer font-medium shrink-0">
              <Plus size={15} className="mr-1.5" />
              Add Category
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Existing Categories List */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Existing Envelopes ({dbCategories.length})
        </h3>
        <CategoriesListClient categories={dbCategories} />
      </div>
    </div>
  );
}
