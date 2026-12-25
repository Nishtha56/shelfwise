// Set before the app is imported. Real values in .env do not override these.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://unused';
process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough-1234';
