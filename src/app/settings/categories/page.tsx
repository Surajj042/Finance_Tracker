import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { categories } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveCategory } from "@/app/dashboard/actions";
import { CategoriesListClient } from "@/app/profile/categories/CategoriesListClient";
import { Plus } from "lucide-react";

export default async function SettingsCategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { ensureDefaultCategories } = await import('@/lib/default-categories');
  let dbCategories = await db.query.categories.findMany({
    where: eq(categories.userId, user.id)
  });
  if (dbCategories.length === 0) {
    dbCategories = await ensureDefaultCategories(user.id, user.email ?? '');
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
          <form action={saveCategory} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Category Name
              </label>
              <Input 
                name="name" 
                placeholder="e.g. Health & Fitness, Freelance, SaaS Subs" 
                required 
                className="bg-background border-border text-sm" 
              />
            </div>
            <div className="w-full sm:w-44 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Category Type
              </label>
              <Select name="type" defaultValue="expense" required>
                <SelectTrigger className="bg-background border-border text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense Envelope</SelectItem>
                  <SelectItem value="income">Income Stream</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full sm:w-auto shadow-xs cursor-pointer">
              <Plus size={14} className="mr-1.5" />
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
