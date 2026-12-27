const { z } = require('zod');
const { isCountry } = require('../services/regions');

const register = z.object({
  username: z.string().trim().min(3).max(50).regex(/^[a-zA-Z0-9_]+$/, 'Only letters, numbers and underscore'),
  email: z.string().trim().toLowerCase().email().max(100),
  password: z.string().min(8, 'Min 8 characters').max(72),
  timezone_offset: z.number().int().min(-720).max(840).optional(), // minutes from UTC (Pakistan = 300)
});

const login = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const currentPassword = z.string().min(1, 'Enter your password').max(200);

const recover = z.object({
  email: login.shape.email,
  recovery_code: z.string().trim().min(1, 'Enter your recovery code').max(60),
  password: register.shape.password,
});
const updateMe = z.object({
  show_on_leaderboard: z.boolean(),
  country: z.string().refine(isCountry, 'Choose a country from the list').nullable(),
  region: z.string().nullable(), // checked against the country in the controller
}).partial().refine((body) => Object.keys(body).length > 0, 'Nothing to change');
const changePassword = z.object({ current_password: currentPassword, password: register.shape.password });
const confirmPassword = z.object({ password: currentPassword });

module.exports = { register, login, recover, updateMe, changePassword, confirmPassword };
