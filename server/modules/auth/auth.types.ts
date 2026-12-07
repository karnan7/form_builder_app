export type SessionContext = {
  userAgent?: string;
  ip?: string;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: Date;
};
