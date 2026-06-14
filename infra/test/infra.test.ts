import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { InfraStack } from '../lib/infra-stack';

test('Feedback table created', () => {
  const app = new cdk.App();
  const stack = new InfraStack(app, 'MyTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::DynamoDB::Table', {
    BillingMode: 'PAY_PER_REQUEST',
    KeySchema: [
      {
        AttributeName: 'feedback_id',
        KeyType: 'HASH',
      },
    ],
    AttributeDefinitions: [
      {
        AttributeName: 'feedback_id',
        AttributeType: 'S',
      },
    ],
    TableName: 'mental-chatbot-feedback',
  });
});

test('Docs bucket created', () => {
  const app = new cdk.App();
  const stack = new InfraStack(app, 'MyDocsTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::S3::Bucket', {
    BucketName: 'mental-chatbot-docs',
    VersioningConfiguration: {
      Status: 'Enabled',
    },
    BucketEncryption: {
      ServerSideEncryptionConfiguration: [
        {
          ServerSideEncryptionByDefault: {
            SSEAlgorithm: 'AES256',
          },
        },
      ],
    },
    CorsConfiguration: {
      CorsRules: [
        {
          AllowedHeaders: ['*'],
          AllowedMethods: ['GET', 'PUT', 'POST', 'HEAD'],
          AllowedOrigins: ['http://localhost:3000', 'http://localhost:5173'],
        },
      ],
    },
  });
});

test('EKS cluster stub created', () => {
  const app = new cdk.App();
  const stack = new InfraStack(app, 'MyEksTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::EC2::VPC', {
    EnableDnsHostnames: true,
    EnableDnsSupport: true,
  });

  template.hasResourceProperties('AWS::EKS::Cluster', {
    Name: 'mental-chatbot-eks',
    Version: '1.31',
    ResourcesVpcConfig: {
      EndpointPrivateAccess: false,
      EndpointPublicAccess: true,
    },
  });
});

test('GPU nodegroup stub created', () => {
  const app = new cdk.App();
  const stack = new InfraStack(app, 'MyGpuNodegroupTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::EKS::Nodegroup', {
    AmiType: 'AL2_x86_64_GPU',
    CapacityType: 'ON_DEMAND',
    DiskSize: 100,
    InstanceTypes: ['g5.xlarge'],
    NodegroupName: 'gpu-small',
    ScalingConfig: {
      DesiredSize: 0,
      MinSize: 0,
      MaxSize: 1,
    },
    Labels: {
      workload: 'gpu',
    },
  });
});
