export type StructuredIngredient = { original: string; amount: string; unit: string; product: string; preparation: string; canonical_product: string; confidence: string; is_heading: boolean };
export type RecipeStep = { text: string; title: string; ingredients: string[] };
export type IngredientMatch = { recipe_id: number; matched: string[]; missing: string[]; uncertain: string[]; score: number };
import { removeToken } from "./auth";

export type Recipe = {
  instruction_details?: RecipeStep[];
  id: number;
  title: string;
  source_url: string;
  image_url?: string | null;
  servings?: string | null;
  total_time?: number | null;
  structured_ingredients?: StructuredIngredient[];
  ingredients: string[];
  instructions: string[];
  rating?: number | null;
  category?: string | null;
  notes?: string | null;
};

export type RecipeDraft = {
  instruction_details?: RecipeStep[] | null;
  title: string;
  source_url: string;
  image_url?: string | null;
  image_options?: string[] | null;
  converted_ingredients?: string[] | null;
  unit_warnings?: string[] | null;
  servings?: string | null;
  total_time?: number | null;
  ingredients: string[];
  instructions: string[];
  rating?: number | null;
  category?: string | null;
  notes?: string | null;
};

const API_BASE_URL = "/api/backend";

export async function refreshRecipeStepIngredients(id: number): Promise<Recipe> {
  const response = await fetch(`${API_BASE_URL}/recipes/${id}/refresh-step-ingredients`, { method: "POST", headers: { "Content-Type": "application/json" } });
  throwIfAuthFailed(response, "Please log in again.");
  if (!response.ok) throw new Error(await getErrorMessage(response, "Could not refresh step ingredients."));
  return response.json();
}

export type ShoppingItem = {
  source_lines?: string[];
  id: number;
  name: string;
  quantity: string;
  icon_key: string;
  completed: boolean;
  updated_at: string;
};

async function shoppingRequest(path: string, method = "GET", body?: unknown): Promise<ShoppingItem | ShoppingItem[]> {
  const response = await fetch(`${API_BASE_URL}/shopping-items${path}`, {
    method,
    headers: getAuthHeaders(),
    cache: "no-store",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 401) {
    removeToken();
    throw new AuthSessionExpiredError();
  }
  if (!response.ok) throw new Error(await getErrorMessage(response, "Could not save your shopping list. Please try again."));
  return response.json();
}

export async function getShoppingItems(): Promise<ShoppingItem[]> {
  return shoppingRequest("") as Promise<ShoppingItem[]>;
}

export async function addShoppingItem(item: { name: string; quantity: string; icon_key: string }): Promise<ShoppingItem> {
  return shoppingRequest("", "POST", item) as Promise<ShoppingItem>;
}

export async function setShoppingItemCompleted(id: number, completed: boolean): Promise<ShoppingItem> {
  return shoppingRequest(`/${id}`, "PATCH", { completed }) as Promise<ShoppingItem>;
}

export class AuthSessionExpiredError extends Error {
  constructor() {
    super("Your login has expired. Please log in again.");
    this.name = "AuthSessionExpiredError";
  }
}

async function getErrorMessage(
  response: Response,
  fallbackMessage: string,
): Promise<string> {
  const errorData = await response.json().catch(() => null);

  if (typeof errorData?.detail === "string") {
    const translations: Record<string, string> = { "Wrong password": "Incorrect password.", "Too many login attempts. Please try again later.": "Too many login attempts. Please wait 15 minutes.", "Missing authorization header": "Please log in first.", "Token expired": "Your login has expired.", "Invalid token": "Please log in again." };
    return translations[errorData.detail] || errorData.detail;
  }
  if (Array.isArray(errorData?.detail)) {
    return errorData.detail.map((issue: { loc?: (string | number)[]; msg?: string }) =>
      `${issue.loc?.slice(1).join(".") || "Recipe"}: ${issue.msg || "Invalid value"}`
    ).join("; ");
  }
  return fallbackMessage;
}

function throwIfAuthFailed(response: Response, message: string): void {
  if (response.status !== 401) {
    return;
  }

  {
    removeToken();
    throw new AuthSessionExpiredError();
  }
}

function getAuthHeaders(): HeadersInit { return { "Content-Type": "application/json" }; }

export async function loginAdmin(password: string, remember = false): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password, remember }),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Login failed. Please try again."));
  }

  const data = await response.json();
  return String(data.expires_at);
}

export async function scrapeRecipe(url: string): Promise<RecipeDraft> {
  const response = await fetch(`${API_BASE_URL}/recipes/scrape`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    const message = await getErrorMessage(
      response,
      `Could not scrape recipe. Status: ${response.status}`,
    );

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }

  return response.json();
}

export async function saveRecipe(recipe: RecipeDraft): Promise<Recipe> {
  const response = await fetch(`${API_BASE_URL}/recipes`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(recipe),
  });

  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not save recipe");

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }

  return response.json();
}

export async function importRecipeHtml(url: string, file: File): Promise<RecipeDraft> {
  const formData = new FormData();
  formData.append("source_url", url);
  formData.append("file", file);
  const response = await fetch(`${API_BASE_URL}/recipes/import-html`, {
    method: "POST",
    headers: getAuthOnlyHeaders(),
    body: formData,
  });
  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not import this saved page.");
    throwIfAuthFailed(response, message);
    throw new Error(message);
  }
  return response.json();
}

export async function importRecipeText(url: string, text: string): Promise<RecipeDraft> {
  const response = await fetch(`${API_BASE_URL}/recipes/import-text`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ url, text }),
  });
  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not import this recipe text.");
    throwIfAuthFailed(response, message);
    throw new Error(message);
  }
  return response.json();
}

export async function getRecipes(): Promise<Recipe[]> {
  const response = await fetch(`${API_BASE_URL}/recipes`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Could not load recipes");
  }

  return response.json();
}

export async function getRecipe(id: string): Promise<Recipe> {
  const url = `${API_BASE_URL}/recipes/${id}`;

  const response = await fetch(url, {
    cache: "no-store",
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Could not load recipe. Status: ${response.status}. URL: ${url}. ${errorText}`,
    );
  }

  return response.json();
}

export async function updateRecipe(
  id: number,
  recipe: RecipeDraft,
): Promise<Recipe> {
  const response = await fetch(`${API_BASE_URL}/recipes/${id}`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(recipe),
  });

  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not update recipe");

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }

  return response.json();
}

export async function deleteRecipe(id: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/recipes/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not delete recipe");

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }
}

export type RecipeImage = {
  id: number;
  recipe_id: number;
  image_url: string;
  public_id?: string | null;
  is_cover: boolean;
  created_at: string;
};

function getAuthOnlyHeaders(): HeadersInit { return {}; }

export async function getRecipeImages(recipeId: number): Promise<RecipeImage[]> {
  const response = await fetch(`${API_BASE_URL}/recipes/${recipeId}/images`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Could not load recipe images");
  }

  return response.json();
}

export async function uploadRecipeImage(
  recipeId: number,
  file: File
): Promise<RecipeImage> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/recipes/${recipeId}/images`, {
    method: "POST",
    headers: getAuthOnlyHeaders(),
    body: formData,
  });

  if (!response.ok) {
    const message = await getErrorMessage(
      response,
      `Could not upload image. Status: ${response.status}`,
    );

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }

  return response.json();
}

export async function setRecipeCoverImage(
  recipeId: number,
  imageId: number
): Promise<RecipeImage> {
  const response = await fetch(
    `${API_BASE_URL}/recipes/${recipeId}/images/${imageId}/cover`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    const message = await getErrorMessage(
      response,
      "Could not set cover image",
    );

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }

  return response.json();
}

export async function deleteRecipeImage(
  recipeId: number,
  imageId: number
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/recipes/${recipeId}/images/${imageId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    const message = await getErrorMessage(response, "Could not delete image");

    throwIfAuthFailed(response, message);
    throw new Error(message);
  }
}
