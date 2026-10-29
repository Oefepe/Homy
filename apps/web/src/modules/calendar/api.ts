import { useCollection, useCollectionMutations } from '../../workspace/collections';

/** Events live in `homes/{homeId}/events`. Task due dates and bills come from their own modules. */
export const useEvents = () => useCollection('events');
export const useEventMutations = () => useCollectionMutations('events');
