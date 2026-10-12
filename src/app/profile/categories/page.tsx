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
import { Badge } from "@/components/ui/badge";
import { Tag } from "lucide-react";
import { saveCategory } from "@/app/dashboard/actions";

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
        {dbCategories.length === 0 ? (
          <div className="p-8 border border-border border-dashed bg-card/5 rounded-xl text-center">
            <Tag className="w-8 h-8 mx-auto text-muted-foreground mb-3 opacity-20" />
            <p className="text-sm text-muted-foreground">No custom categories found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {dbCategories.map(cat => (
              <div key={cat.id} className="flex items-center justify-between p-4 border border-border bg-card/10 rounded-xl hover:border-border/80 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${cat.type === 'income' ? 'bg-emerald-500/10' : 'bg-rose-500/10'}`}>
                    <Tag size={16} className={cat.type === 'income' ? 'text-emerald-500' : 'text-rose-500'} />
                  </div>
                  <span className="font-medium">{cat.name}</span>
                </div>
                <Badge variant="outline" className={cat.type === 'income' ? 'border-emerald-500/20 text-emerald-500 bg-emerald-500/5' : 'border-rose-500/20 text-rose-500 bg-rose-500/5'}>
                  {cat.type}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
