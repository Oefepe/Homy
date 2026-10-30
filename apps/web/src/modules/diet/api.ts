import { useCollection, useCollectionMutations } from '../../workspace/collections';

/** Diet keeps three collections: `recipes`, `meals` (the week plan) and `shopping` (the list). */
export const useRecipes = () => useCollection('recipes');
export const useRecipeMutations = () => useCollectionMutations('recipes');
export const useMeals = () => useCollection('meals');
export const useMealMutations = () => useCollectionMutations('meals');
export const useShopping = () => useCollection('shopping');
export const useShoppingMutations = () => useCollectionMutations('shopping');
