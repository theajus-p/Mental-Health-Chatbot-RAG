import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as eks from 'aws-cdk-lib/aws-eks';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export class InfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const feedbackTable = new dynamodb.Table(this, 'FeedbackTable', {
      tableName: 'mental-chatbot-feedback',
      partitionKey: {
        name: 'feedback_id',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    new cdk.CfnOutput(this, 'FeedbackTableName', {
      value: feedbackTable.tableName,
      description: 'DynamoDB table used to store chatbot feedback events.',
    });

    new cdk.CfnOutput(this, 'FeedbackTableArn', {
      value: feedbackTable.tableArn,
      description: 'ARN of the feedback DynamoDB table.',
    });

    const docsBucket = new s3.Bucket(this, 'DocsBucket', {
      bucketName: 'mental-chatbot-docs',
      versioned: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      cors: [
        {
          allowedOrigins: ['http://localhost:3000', 'http://localhost:5173'],
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
            s3.HttpMethods.HEAD,
          ],
          allowedHeaders: ['*'],
        },
      ],
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    new cdk.CfnOutput(this, 'DocsBucketName', {
      value: docsBucket.bucketName,
      description: 'S3 bucket used to store chatbot source documents.',
    });

    new cdk.CfnOutput(this, 'DocsBucketArn', {
      value: docsBucket.bucketArn,
      description: 'ARN of the source documents bucket.',
    });

    // Stub EKS control plane for Week 2. Node groups can be added later.
    const eksVpc = new ec2.Vpc(this, 'EksVpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: 'public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
      ],
    });

    const eksClusterSecurityGroup = new ec2.SecurityGroup(
      this,
      'EksClusterSecurityGroup',
      {
        vpc: eksVpc,
        description: 'Security group for the EKS control plane stub.',
        allowAllOutbound: true,
      },
    );

    const eksClusterRole = new iam.Role(this, 'EksClusterRole', {
      assumedBy: new iam.ServicePrincipal('eks.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEKSClusterPolicy'),
      ],
    });

    const eksCluster = new eks.CfnCluster(this, 'EksCluster', {
      name: 'mental-chatbot-eks',
      version: '1.31',
      roleArn: eksClusterRole.roleArn,
      resourcesVpcConfig: {
        endpointPrivateAccess: false,
        endpointPublicAccess: true,
        securityGroupIds: [eksClusterSecurityGroup.securityGroupId],
        subnetIds: eksVpc.publicSubnets.map((subnet) => subnet.subnetId),
      },
    });

    const eksGpuNodegroupRole = new iam.Role(this, 'EksGpuNodegroupRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEKSWorkerNodePolicy'),
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'AmazonEC2ContainerRegistryReadOnly',
        ),
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEKS_CNI_Policy'),
      ],
    });

    const eksGpuNodegroup = new eks.CfnNodegroup(this, 'EksGpuNodegroup', {
      clusterName: eksCluster.ref,
      nodeRole: eksGpuNodegroupRole.roleArn,
      nodegroupName: 'gpu-small',
      subnets: eksVpc.publicSubnets.map((subnet) => subnet.subnetId),
      amiType: eks.NodegroupAmiType.AL2_X86_64_GPU,
      instanceTypes: ['g5.xlarge'],
      capacityType: 'ON_DEMAND',
      diskSize: 100,
      labels: {
        workload: 'gpu',
      },
      scalingConfig: {
        desiredSize: 0,
        minSize: 0,
        maxSize: 1,
      },
    });

    new cdk.CfnOutput(this, 'EksClusterName', {
      value: eksCluster.name ?? 'mental-chatbot-eks',
      description: 'Name of the EKS control plane stub.',
    });

    new cdk.CfnOutput(this, 'EksClusterArn', {
      value: eksCluster.attrArn,
      description: 'ARN of the EKS control plane stub.',
    });

    new cdk.CfnOutput(this, 'EksVpcId', {
      value: eksVpc.vpcId,
      description: 'VPC hosting the EKS control plane stub.',
    });

    new cdk.CfnOutput(this, 'EksGpuNodegroupName', {
      value: eksGpuNodegroup.nodegroupName ?? 'gpu-small',
      description: 'Name of the GPU-capable managed nodegroup stub.',
    });
  }
}
