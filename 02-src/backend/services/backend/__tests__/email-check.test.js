process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../index.js');

test.each([['not-an-email', 400], ['jane@example', 400], [{ a: 1 }, 400], [' jane.doe+truck@mail.example.co.uk ', 200], ['', 200]])(
  'email %j answers %i', async (email, status) => {
    const res = await request(app).post('/saveSubmission').send({
      payload: { equipmentType: 'automotive', model: 'Camry', problemDescription: 'Grinds when starting', email }
    });
    expect(res.status).toBe(status);
    if (status === 400) expect(res.body.details).toContain("Field 'email' must be a complete email address");
  });
