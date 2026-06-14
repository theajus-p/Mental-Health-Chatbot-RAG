# Mental Health Chatbot Infra

This CDK app currently provisions the local Day 6 infrastructure stub from the
project plan:

- `FeedbackTable` in DynamoDB for chatbot feedback events
- `mental-chatbot-docs` in S3 with versioning and local-dev CORS
- `mental-chatbot-eks` as an EKS control plane stub in a dedicated VPC
- `gpu-small` as a GPU-oriented managed nodegroup stub with zero desired nodes

The workload deployment layer now lives in the Helm chart at
`infra/helm/mental-health-chatbot`.

## Useful commands

* `npm run build`   compile typescript to js
* `npm run watch`   watch for changes and compile
* `npm run test`    perform the jest unit tests
* `npx cdk synth`   preview the generated CloudFormation template
* `npx cdk deploy`  deploy this stack to your default AWS account/region
* `npx cdk diff`    compare deployed stack with current state
