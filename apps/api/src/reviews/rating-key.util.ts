export interface RatedWork {
  userId: string;
  targetType: string;
  targetId: string;
}

export const ratingKey = ({ userId, targetType, targetId }: RatedWork) =>
  `${userId}:${targetType}:${targetId}`;
