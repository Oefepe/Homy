import { useCollection, useCollectionMutations } from '../../workspace/collections';

/** Tasks live in `homes/{homeId}/tasks`. */
export const useTasks = () => useCollection('tasks');
export const useTaskMutations = () => useCollectionMutations('tasks');
