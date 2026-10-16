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
import { CategoriesListClient } from "./CategoriesListClient";

export default async function CategoriesPage() {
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
    <div className="space-y-8 w-full">
      <div>
        <h2 className="text-3xl font-medium tracking-tight mb-2">Categories</h2>
        <p className="text-muted-foreground">Manage your income and expense categories.</p>
      </div>

      <Card className="border-border bg-card/50 shadow-sm backdrop-blur-sm">
        <CardHeader>
          <CardTitle>Add New Category</CardTitle>
          <CardDescription>Create a custom category for tracking transactions.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={saveCategory} className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="flex-1 space-y-2">
              <label className="text-sm font-medium">New Category Name</label>
              <Input name="name" placeholder="e.g. Groceries" required className="bg-background border-border" />
            </div>
            <div className="w-full sm:w-40 space-y-2">
              <label className="text-sm font-medium">Type</label>
              <Select name="type" defaultValue="expense" required>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full sm:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)]">Add Category</Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h3 className="text-lg font-medium">Existing Categories</h3>
        <CategoriesListClient categories={dbCategories} />
      </div>
    </div>
  );
}
