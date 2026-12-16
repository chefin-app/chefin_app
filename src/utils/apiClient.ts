import { handleMockRequest } from '@/src/mocks/api';
import { installMockFetch } from '@/src/mocks/install';
import { isMockMode } from '@/src/mocks/mode';

if (isMockMode) installMockFetch();

export const apiFetch = async (input: string, init?: RequestInit): Promise<Response> => {
  if (isMockMode) {
    return handleMockRequest(input, init) as unknown as Response;
  }
  return fetch(input, init);
};
