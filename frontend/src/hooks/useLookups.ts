import { useEffect, useState } from 'react';
import type { ClientOption, ServiceCategory, User } from '../types';
import { clientsApi, servicesApi, usersApi } from '../services/endpoints';

/** Dropdown data shared by several forms / filters. */
export function useServices() {
  const [services, setServices] = useState<ServiceCategory[]>([]);
  useEffect(() => {
    servicesApi.list().then(setServices).catch(() => undefined);
  }, []);
  return services;
}

export function useClientOptions(includeArchived = false) {
  const [clients, setClients] = useState<ClientOption[]>([]);
  useEffect(() => {
    clientsApi.options(includeArchived).then(setClients).catch(() => undefined);
  }, [includeArchived]);
  return clients;
}

export function useUsers() {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => {
    usersApi.list().then(setUsers).catch(() => undefined);
  }, []);
  return users;
}
