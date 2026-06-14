# Mental Health Chatbot Helm Chart

This chart deploys:

- Separate FastAPI backend services for `small` and `large` model variants
- A React frontend service
- A backend `ConfigMap` for runtime settings
- Optional backend PVCs for model, Chroma, and feedback data storage
- Optional ingress rules

## Notes

- The model backends are scheduled onto nodes labeled `workload=gpu` by
  default, which matches the `gpu-small` nodegroup stub in the CDK stack.
- The backend chart mounts `/app/models`, `/app/chroma_store`, and `/app/data`.
  By default they use `emptyDir`. Switch them to `type: pvc` in `values.yaml`
  when you want persistent storage.
- `values.prod.yaml` is included as a starting point for EKS deployment with
  separate `small` and `large` services, PVC-backed storage, and ingress paths
  for `/api/small` and `/api/large`.
- The frontend image must be built with the correct `VITE_BACKEND_URL` before
  you publish it, because the current frontend reads that value at build time.

## Useful Commands

```bash
helm lint infra/helm/mental-health-chatbot
helm template mental-health-chatbot infra/helm/mental-health-chatbot
helm upgrade --install mental-health-chatbot infra/helm/mental-health-chatbot
```
