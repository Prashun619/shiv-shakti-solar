import { supabase } from "./supabase";

export async function getSavedLetterheads() {
  const { data, error } = await supabase
    .from("saved_letterheads")
    .select("id, title, content, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) throw error;

  return data || [];
}

export async function saveLetterhead({ id, title, content }) {
  const cleanTitle = String(title || "").trim();

  if (!cleanTitle) {
    throw new Error("Please enter a letterhead title.");
  }

  const values = {
    title: cleanTitle,
    content: String(content || ""),
  };

  let query;

  if (id) {
    query = supabase
      .from("saved_letterheads")
      .update({
        ...values,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
  } else {
    query = supabase
      .from("saved_letterheads")
      .insert(values);
  }

  const { data, error } = await query
    .select("id, title, content, created_at, updated_at")
    .single();

  if (error) throw error;

  return data;
}

// Permanently delete a saved letterhead.
export async function deleteSavedLetterhead(id) {
  const { error } = await supabase
    .from("saved_letterheads")
    .delete()
    .eq("id", id);

  if (error) throw error;
}
