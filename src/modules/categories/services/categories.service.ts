import { ApiClient } from '../../../services/apiClient';
import { FoodCategory } from '../../../types';

export const categoriesService = {
  getAll: async () => {
    return ApiClient.get<{ success: boolean; categories: FoodCategory[] }>('/categories/admin');
  },

  create: async (category: Partial<FoodCategory>) => {
    return ApiClient.post<{ success: boolean; category: FoodCategory; message: string }>('/categories/admin', category);
  },

  update: async (id: string, updates: Partial<FoodCategory>) => {
    return ApiClient.patch<{ success: boolean; category: FoodCategory; message: string }>(`/categories/admin/${id}`, updates);
  },

  delete: async (id: string) => {
    return ApiClient.delete<{ success: boolean; message: string }>(`/categories/admin/${id}`);
  },
};
