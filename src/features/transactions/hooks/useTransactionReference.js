import { useContext } from 'react';
import { useResource } from '../../../hooks/useResource.js';
import { TransactionReferenceContext } from './transaction-reference-context.js';

const UNAVAILABLE = Object.freeze({
  status: 'error',
  value: null,
  error: new Error('No transaction reference'),
});
const NEVER_SETTLES = new Promise(() => {});
const unavailableLoad = () => NEVER_SETTLES;

export function useTransactionReferenceClient() {
  return useContext(TransactionReferenceContext);
}

export function useTransactionIndex() {
  const client = useTransactionReferenceClient();
  const resource = useResource(client ?? 'unavailable', client ? () => client.loadIndex() : unavailableLoad);
  return client ? resource : UNAVAILABLE;
}

export function useTransactionEntry(kind, name) {
  const client = useTransactionReferenceClient();
  const resource = useResource(
    client ? `${kind}:${name}` : 'unavailable',
    client ? () => client.loadEntry(kind, name) : unavailableLoad,
  );
  return client ? resource : UNAVAILABLE;
}
