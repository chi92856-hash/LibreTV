import api from '../../remake/api.cjs';
export default request => api.handleApi(request, { PASSWORD: Netlify.env.get('PASSWORD') });
export const config = { path: '/api/*' };
