import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveCategory } from "@/app/(workspace)/dashboard/actions";
import { CategoriesListClient } from "@/components/settings/CategoriesListClient";
import { Plus } from "lucide-react";

export default async function SettingsCategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData();
  const dbCategories = data.categories;

  return (
    <div className="space-y-6 w-full">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Create Category</CardTitle>
          <CardDescription className="text-xs">
            Add a custom expense, income, or transfer category to organize your ledger.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            action={async (formData: FormData) => {
              "use server";
              await saveCategory(formData);
            }}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="create-category-name"
                className="text-xs font-medium text-muted-foreground"
              >
                Category Name
              </label>
              <Input
                id="create-category-name"
                name="name"
                placeholder="e.g. Health & Fitness, Freelance, Subscriptions"
                required
                className="h-10 bg-background border-border text-base lg:text-sm px-3.5"
              />
            </div>
            <div className="w-full sm:w-52 space-y-1.5">
              <label
                htmlFor="create-category-type"
                className="text-xs font-medium text-muted-foreground"
              >
                Type
              </label>
              <Select name="type" defaultValue="expense" required>
                <SelectTrigger
                  id="create-category-type"
                  className="h-10 bg-background border-border text-base lg:text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="submit"
              className="h-10 px-4 w-full sm:w-auto cursor-pointer shrink-0"
            >
              <Plus size={15} className="mr-1.5" />
              Add Category
            </Button>
          </form>
        </CardContent>
      </Card>

      <CategoriesListClient categories={dbCategories} />
    </div>
  );
}
